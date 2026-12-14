package com.app.api.routing.console

import com.app.api.dto.*
import com.app.api.routing.BlogRoleKey
import com.app.domain.model.BlogRole
import com.app.domain.model.PostStatus
import com.app.infrastructure.security.UserPrincipal
import com.app.service.AiService
import com.app.service.BlogService
import com.app.service.DeliveryService
import com.app.service.NewsletterService
import com.app.service.OgImageService
import com.app.service.PostService
import com.app.service.PostContent
import com.app.service.RevisionService
import com.app.service.SchedulerService
import com.app.service.StudioConflictException
import com.app.service.TagService
import io.ktor.http.*
import io.ktor.server.auth.*
import io.ktor.server.request.*
import io.ktor.server.response.*
import io.ktor.server.routing.*
import io.ktor.server.application.ApplicationCall

private fun ApplicationCall.authorId(): Long? =
    if (attributes[BlogRoleKey] == BlogRole.AUTHOR) principal<UserPrincipal>()!!.userId else null

private suspend fun PostService.getBlogScopedVariant(blogId: Long, postId: Long, languageCode: String) =
    getPostById(postId, blogId)?.variants?.firstOrNull {
        it.languageCode == languageCode.trim().lowercase()
    }

internal fun ApplicationCall.requireEditor() {
    if (authorId() != null) throw IllegalAccessException("This action requires an editor.")
}

fun Route.consolePostRoutes(
    postService: PostService,
    revisionService: RevisionService,
    aiService: AiService,
    newsletterService: NewsletterService,
    schedulerService: SchedulerService,
    ogImageService: OgImageService,
    blogService: BlogService,
    tagService: TagService,
    deliveryService: DeliveryService
) {
    route("/posts") {
        post("/content-preview") {
            val draft = call.receive<PostContentPreviewRequest>()
            val preview = PostContent.preview(draft.title, draft.description, draft.contentHtml, draft.languageCode)
            call.respond(PostContentPreviewDto(preview.excerpt, preview.hasTitleHeading))
        }

        post("/render-preview") {
            val blogId = call.parameters["blogId"]!!.toLong()
            val blog = blogService.getBlogById(blogId)
                ?: return@post call.respond(HttpStatusCode.NotFound, "Blog not found")
            val draft = call.receive<PostRenderPreviewRequest>()
            val rendered = deliveryService.renderPostPreview(blog, draft)
            call.respond(PostRenderPreviewDto(rendered.content))
        }

        post("/scheduler/run") {
            call.requireEditor()
            val blogId = call.parameters["blogId"]!!.toLong()
            val count = schedulerService.publishDuePosts(blogId)
            call.respond(HttpStatusCode.OK, SchedulerRunResponse(publishedCount = count, message = "Checked and published $count due posts"))
        }

        get {
            val blogId = call.parameters["blogId"]!!.toLong()
            val lang = call.request.queryParameters["language"]
            val statusStr = call.request.queryParameters["status"]
            val status = statusStr?.let { runCatching { PostStatus.valueOf(it.uppercase()) }.getOrNull() }
            val isPage = call.request.queryParameters["isPage"]?.toBooleanStrictOrNull()

            val posts = postService.listPosts(blogId, lang, status, isPage)
            call.respond(HttpStatusCode.OK, posts)
        }

        post {
            val blogId = call.parameters["blogId"]!!.toLong()
            val request = call.receive<CreatePostRequest>()
            if (request.status != PostStatus.DRAFT) call.requireEditor()
            val post = postService.createPost(blogId, request, call.principal<UserPrincipal>()!!.userId)
            call.respond(HttpStatusCode.Created, post)
        }

        route("/{postId}") {
            get("/series-order-conflict") {
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val slug = call.request.queryParameters["slug"]?.trim()?.lowercase()
                    ?: return@get call.respond(HttpStatusCode.BadRequest)
                val order = call.request.queryParameters["order"]?.toIntOrNull()
                    ?: return@get call.respond(HttpStatusCode.BadRequest)
                call.respond(mapOf("duplicate" to postService.hasSeriesOrderConflict(blogId, postId, slug, order)))
            }

            get {
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val post = postService.getPostById(postId, blogId, includeStudioDrafts = true)
                    ?: return@get call.respond(HttpStatusCode.NotFound, "Post not found")
                call.respond(HttpStatusCode.OK, post)
            }

            put {
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val request = call.receive<UpdatePostRequest>()
                val post = postService.updatePostBase(postId, blogId, request, call.authorId())
                call.respond(HttpStatusCode.OK, post)
            }

            delete {
                call.requireEditor()
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val deleted = postService.deletePost(postId, blogId)
                if (deleted) {
                    call.respond(HttpStatusCode.NoContent)
                } else {
                    call.respond(HttpStatusCode.NotFound, "Post not found")
                }
            }

            post("/duplicate") {
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val duplicated = postService.duplicatePost(postId, blogId, call.principal<UserPrincipal>()!!.userId, call.authorId())
                call.respond(HttpStatusCode.Created, duplicated)
            }

            put("/variants/{languageCode}") {
                val principal = call.principal<UserPrincipal>()!!
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val lang = call.parameters["languageCode"]!!
                val request = call.receive<UpdateVariantRequest>()
                val variant = postService.saveVariant(postId, blogId, lang, request, principal.userId, authorId = call.authorId())
                call.respond(HttpStatusCode.OK, variant)
            }

            post("/variants/{languageCode}") {
                val principal = call.principal<UserPrincipal>()!!
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val lang = call.parameters["languageCode"]!!
                val request = call.receive<UpdateVariantRequest>()
                val variant = postService.saveVariant(
                    postId, blogId, lang, request, principal.userId, authorId = call.authorId(), createOnly = true
                )
                call.respond(HttpStatusCode.Created, variant)
            }

            put("/variants/{languageCode}/studio-draft") {
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val languageCode = call.parameters["languageCode"]!!
                val request = call.receive<StudioDraftRequest>()
                call.respond(postService.saveStudioDraft(postId, blogId, languageCode, request, call.authorId()))
            }

            // --- REAL-TIME SOCIAL OG IMAGE CARD PREVIEW ---
            get("/og-preview") {
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val blog = blogService.getBlogById(blogId)
                    ?: return@get call.respond(HttpStatusCode.NotFound, "Blog not found")
                val post = postService.getPostById(postId, blogId)
                    ?: return@get call.respond(HttpStatusCode.NotFound, "Post not found")
                val lang = call.request.queryParameters["language"] ?: "en"
                val variant = post.variants.find { it.languageCode == lang } ?: post.variants.firstOrNull()
                    ?: return@get call.respond(HttpStatusCode.NotFound, "No variant found for language")

                val svg = ogImageService.renderOgSvg(blog, variant.slug, allowDrafts = true)
                    ?: return@get call.respond(HttpStatusCode.NotFound, "Failed to render card preview")

                call.response.header(HttpHeaders.CacheControl, "no-cache, no-store")
                call.respondText(svg, ContentType("image", "svg+xml"))
            }

            // --- REVISIONS ---
            get("/variants/{languageCode}/revisions") {
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val lang = call.parameters["languageCode"]!!
                val variant = postService.getBlogScopedVariant(blogId, postId, lang)
                    ?: return@get call.respond(HttpStatusCode.NotFound, "Variant not found")
                val revisions = revisionService.listRevisions(variant.id)
                call.respond(HttpStatusCode.OK, revisions)
            }

            post("/variants/{languageCode}/revisions/{revisionId}/restore") {
                val principal = call.principal<UserPrincipal>()!!
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val lang = call.parameters["languageCode"]!!
                val revisionId = call.parameters["revisionId"]!!.toLong()
                val currentVariant = postService.getBlogScopedVariant(blogId, postId, lang)
                    ?: return@post call.respond(HttpStatusCode.NotFound, "Variant not found")
                val rev = revisionService.getRevision(revisionId, currentVariant.id)
                    ?: return@post call.respond(HttpStatusCode.NotFound, "Revision not found")
                if (rev.studioContent != null) {
                    return@post call.respond(
                        HttpStatusCode.Conflict,
                        "Studio snapshots must be restored through the studio restore endpoint."
                    )
                }
                val restored = postService.saveVariant(
                    postId, blogId, lang,
                    UpdateVariantRequest(
                        title = rev.title,
                        slug = rev.slug,
                        subtitle = rev.subtitle.orEmpty(),
                        description = rev.description,
                        contentJson = rev.contentJson,
                        contentHtml = rev.contentHtml
                    ),
                    principal.userId,
                    authorId = call.authorId()
                )
                call.respond(HttpStatusCode.OK, restored)
            }

            post("/variants/{languageCode}/revisions/{revisionId}/studio-restore") {
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val lang = call.parameters["languageCode"]!!
                val revisionId = call.parameters["revisionId"]!!.toLong()
                val currentVariant = postService.getBlogScopedVariant(blogId, postId, lang)
                    ?: return@post call.respond(HttpStatusCode.NotFound, "Variant not found")
                val rev = revisionService.getRevision(revisionId, currentVariant.id)
                    ?: return@post call.respond(HttpStatusCode.NotFound, "Revision not found")
                val restored = postService.restoreStudioRevision(
                    postId, blogId, lang, rev, call.receive<StudioVersion>(), call.principal<UserPrincipal>()!!.userId, call.authorId()
                )
                call.respond(HttpStatusCode.OK, restored)
            }

            // AI Auto-Translation
            post("/ai/translate") {
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val request = call.receive<TranslatePostAiRequest>()

                val post = postService.getPostById(postId, blogId, includeStudioDrafts = true)
                    ?: return@post call.respond(HttpStatusCode.NotFound, "Post not found")
                val sourceLanguage = request.sourceLanguage.trim().lowercase()
                val targetLanguage = request.targetLanguage.trim().lowercase()
                require(sourceLanguage != targetLanguage) { "Choose a different target language." }
                if (post.variants.any { it.languageCode == targetLanguage }) {
                    throw StudioConflictException("A ${targetLanguage.uppercase()} variant already exists.")
                }
                val sourceVariant = post.variants.find { it.languageCode == sourceLanguage }
                    ?: return@post call.respond(
                        HttpStatusCode.BadRequest,
                        "Source language variant '${request.sourceLanguage}' not found"
                    )

                val draft = sourceVariant.studioDraft?.content
                val version = StudioVersion(sourceVariant.updatedAt, sourceVariant.studioDraft?.revision)
                if (request.sourceVersion != null && request.sourceVersion != version) {
                    throw StudioConflictException("The source draft changed. Reload it before translating.")
                }
                val translation = aiService.translate(
                    sourceTitle = draft?.title ?: sourceVariant.title,
                    sourceDescription = draft?.description ?: sourceVariant.description,
                    sourceContentHtml = draft?.contentHtml ?: sourceVariant.contentHtml,
                    targetLang = targetLanguage,
                    blogId = blogId,
                    sourceSubtitle = draft?.let { it.subtitle.orEmpty() } ?: sourceVariant.subtitle
                )
                call.respond(
                    TranslationPreviewDto(
                        sourceLanguage, targetLanguage, version,
                        translation.title, translation.slug, translation.description, translation.contentHtml,
                        translation.subtitle
                    )
                )
            }

            post("/ai/translate/apply") {
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val principal = call.principal<UserPrincipal>()!!
                call.respond(HttpStatusCode.Created, postService.saveAiTranslation(
                    postId, blogId, call.receive(), principal.userId, call.authorId()
                ))
            }

            // AI SEO & Title Optimizer
            post("/ai/seo") {
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val request = call.receive<GenerateSeoAiRequest>()

                val post = postService.getPostById(postId, blogId, includeStudioDrafts = true)
                    ?: return@post call.respond(HttpStatusCode.NotFound, "Post not found")

                val variant = post.variants.find { it.languageCode == request.languageCode }
                    ?: return@post call.respond(
                        HttpStatusCode.BadRequest,
                        "Language variant '${request.languageCode}' not found"
                    )

                val seo = aiService.generateSeo(
                    title = request.title ?: variant.studioDraft?.content?.title ?: variant.title,
                    contentHtml = request.contentHtml ?: variant.studioDraft?.content?.contentHtml ?: variant.contentHtml,
                    lang = request.languageCode,
                    blogId = blogId
                )

                call.respond(
                    HttpStatusCode.OK,
                    SeoResponseDto(
                        titles = seo.titles,
                        metaDescription = seo.metaDescription,
                        tags = seo.tags
                    )
                )
            }

            post("/ai/tags") {
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val request = call.receive<GenerateSeoAiRequest>()
                val post = postService.getPostById(postId, blogId, includeStudioDrafts = true)
                    ?: throw NoSuchElementException("Post not found")
                val variant = post.variants.find { it.languageCode == request.languageCode }
                    ?: throw NoSuchElementException("Language variant not found")
                call.respond(aiService.suggestTags(
                    request.title ?: variant.studioDraft?.content?.title ?: variant.title,
                    request.contentHtml ?: variant.studioDraft?.content?.contentHtml ?: variant.contentHtml,
                    variant.languageCode, blogId, tagService.listTags(blogId)
                ))
            }

            // Newsletter dispatch for this post
            post("/send-newsletter") {
                call.requireEditor()
                val blogId = call.parameters["blogId"]!!.toLong()
                val postId = call.parameters["postId"]!!.toLong()
                val request = try {
                    call.receive<SendNewsletterRequest>()
                } catch (_: Exception) {
                    SendNewsletterRequest()
                }

                val res = newsletterService.sendNewsletterForPost(
                    blogId = blogId,
                    postId = postId,
                    customSubject = request.subject,
                    customContentHtml = request.contentHtml
                )
                call.respond(HttpStatusCode.OK, res)
            }
        }
    }
}
