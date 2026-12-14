package com.app.api.routing

import com.app.api.dto.*
import com.app.api.routing.console.*
import com.app.domain.model.BlogRole
import com.app.infrastructure.security.UserPrincipal
import com.app.infrastructure.storage.StorageService
import com.app.service.*
import io.ktor.http.*
import io.ktor.server.application.*
import io.ktor.server.auth.*
import io.ktor.server.request.*
import io.ktor.server.response.*
import io.ktor.server.routing.*
import io.ktor.util.AttributeKey

val BlogRoleKey = AttributeKey<BlogRole>("BlogRole")

fun Route.withBlogAccessGuard(blogService: BlogService, build: Route.() -> Unit): Route {
    val plugin = createRouteScopedPlugin("BlogAccessGuardPlugin") {
        on(AuthenticationChecked) { call ->
            val principal = call.principal<UserPrincipal>() ?: run {
                call.respond(HttpStatusCode.Unauthorized, mapOf("error" to "Authentication required"))
                return@on
            }
            val blogId = call.parameters["blogId"]?.toLongOrNull() ?: run {
                call.respond(HttpStatusCode.BadRequest, mapOf("error" to "Invalid blogId parameter"))
                return@on
            }
            val role = blogService.getUserRoleInBlog(blogId, principal.userId)
            if (role == null) {
                call.respond(
                    HttpStatusCode.Forbidden,
                    mapOf("error" to "Access denied: you do not have permission to access this blog")
                )
                return@on
            }
            call.attributes.put(BlogRoleKey, role)
        }
    }
    install(plugin)
    build()
    return this
}

fun Route.consoleRoutes(
    blogService: BlogService,
    postService: PostService,
    tagService: TagService,
    storageService: StorageService,
    aiService: AiService,
    webhookService: WebhookService,
    importService: ImportService,
    newsletterService: NewsletterService,
    analyticsService: AnalyticsService,
    memberService: MemberService,
    domainService: DomainService,
    commentService: CommentService,
    exportService: ExportService,
    revisionService: RevisionService,
    schedulerService: SchedulerService,
    ogImageService: OgImageService,
    deliveryService: DeliveryService,
    userService: UserService = UserService()
) {
    // 1. Static media uploads endpoint (public)
    get("/uploads/{filename}") {
        val filename = call.parameters["filename"] ?: return@get call.respond(HttpStatusCode.BadRequest)
        val file = storageService.getFile(filename) ?: return@get call.respond(HttpStatusCode.NotFound)
        call.response.header("X-Content-Type-Options", "nosniff")
        if (file.extension.equals("svg", ignoreCase = true)) {
            call.response.header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'")
        }
        call.respondFile(file)
    }

    // 2. Authenticated Console API
    authenticate("auth-jwt") {
        route("/api/console") {

            // --- INVITES ---
            post("/invites/{token}/accept") {
                val principal = call.principal<UserPrincipal>()!!
                val token = call.parameters["token"]!!
                val member = memberService.acceptInvite(token, principal.userId)
                call.respond(HttpStatusCode.OK, member)
            }

            // --- PLATFORM USERS (ADMIN ONLY) ---
            consoleUserRoutes(userService)

            // --- BLOGS ---
            route("/blogs") {
                get {
                    val principal = call.principal<UserPrincipal>()!!
                    val blogs = blogService.listBlogsForUser(principal.userId)
                    call.respond(HttpStatusCode.OK, blogs)
                }

                post {
                    val principal = call.principal<UserPrincipal>()!!
                    val request = call.receive<CreateBlogRequest>()
                    val blog = blogService.createBlog(principal.userId, request)
                    call.respond(HttpStatusCode.Created, blog)
                }

                route("/{blogId}") {
                    withBlogAccessGuard(blogService) {
                        get {
                            val blogId = call.parameters["blogId"]!!.toLong()
                            val blog = blogService.getBlogById(blogId)
                                ?: return@get call.respond(HttpStatusCode.NotFound, "Blog not found")

                            with(blogService) {
                                call.respond(HttpStatusCode.OK, blog.toDto().copy(memberRole = call.attributes[BlogRoleKey]))
                            }
                        }

                        put {
                            val role = call.attributes[BlogRoleKey]
                            if (role != BlogRole.ADMIN) {
                                return@put call.respond(
                                    HttpStatusCode.Forbidden,
                                    mapOf("error" to "Only blog administrators can update blog settings")
                                )
                            }
                            val principal = call.principal<UserPrincipal>()!!
                            val blogId = call.parameters["blogId"]!!.toLong()
                            val request = call.receive<UpdateBlogRequest>()
                            val updated = blogService.updateBlog(blogId, principal.userId, request)
                            call.respond(HttpStatusCode.OK, updated)
                        }

                        // Modular Sub-Routes
                        consolePostRoutes(
                            postService, revisionService, aiService, newsletterService, schedulerService,
                            ogImageService, blogService, tagService, deliveryService
                        )
                        consoleAiRoutes(aiService, postService.supportedLanguages)
                        consoleSubscriberAndTagRoutes(newsletterService, tagService)
                        consoleWebhookRoutes(webhookService)
                        consoleMediaAndImportRoutes(storageService, importService, blogService)
                        consoleCollaborationRoutes(
                            analyticsService,
                            memberService,
                            domainService,
                            commentService,
                            exportService,
                            blogService
                        )
                    }
                }
            }
        }
    }
}
