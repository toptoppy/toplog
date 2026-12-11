package com.app

import com.app.api.dto.*
import com.app.config.AppConfig
import com.app.domain.model.*
import com.sun.net.httpserver.HttpServer
import io.ktor.client.call.*
import io.ktor.client.plugins.contentnegotiation.*
import io.ktor.client.request.*
import io.ktor.client.statement.*
import io.ktor.http.*
import io.ktor.serialization.kotlinx.json.*
import io.ktor.server.testing.*
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.jetbrains.exposed.sql.Database
import org.jetbrains.exposed.sql.SchemaUtils
import org.jetbrains.exposed.sql.transactions.transaction
import org.junit.jupiter.api.BeforeAll
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.io.File
import java.net.InetSocketAddress
import java.time.Instant
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class ApiIntegrationTest {

    companion object {
        @BeforeAll
        @JvmStatic
        fun setupDb() {
            Database.connect(
                url = "jdbc:h2:mem:api_integration_test;DB_CLOSE_DELAY=-1;MODE=PostgreSQL",
                driver = "org.h2.Driver"
            )
            transaction {
                SchemaUtils.create(
                    Users,
                    Blogs,
                    Posts,
                    PostVariants,
                    Tags,
                    PostTags,
                    MediaTable,
                    Webhooks,
                    WebhookDeliveries,
                    Subscribers,
                    Newsletters,
                    PageViews,
                    BlogMembers,
                    BlogInvites,
                    Comments,
                    PostRevisions
                )
            }
        }
    }

    @Test
    fun aiProviderUsesSavedOverrideAndRequiresANewKeyForADifferentEndpoint(@TempDir tempDir: File) = testApplication {
        application { configureApp(createTestConfig(tempDir), initDb = false, startScheduler = false) }
        val client = createClient { install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) } }
        val token = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("ai-settings@test.example", "password123", "AI settings tester"))
        }.body<AuthResponse>().token
        val blog = client.post("/api/console/blogs") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest(subdomain = "ai-settings", title = "AI settings"))
        }.body<BlogDto>()
        val path = "/api/console/blogs/${blog.id}"
        suspend fun update(settings: UpdateBlogRequest) = client.put(path) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(settings)
        }
        suspend fun status() = client.get("$path/ai/status") { bearerAuth(token) }.body<AiStatusDto>()
        suspend fun testConnection(settings: TestAiRequest) = client.post("$path/ai/test") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(settings)
        }.body<AiTestResponseDto>()

        val provider = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        provider.createContext("/openai/v1/chat/completions") { call ->
            val request = Json.parseToJsonElement(call.requestBody.bufferedReader().use { it.readText() }).jsonObject
            val expected = call.requestMethod == "POST" &&
                call.requestHeaders.getFirst("Authorization") == "Bearer fixture-key" &&
                request["model"].toString() == "\"publisher/model\"" &&
                request["messages"]?.jsonArray?.size == 2
            val response = if (expected) """{"choices":[{"message":{"content":"CONNECTED"}}]}""" else "{}"
            val bytes = response.toByteArray()
            call.sendResponseHeaders(if (expected) 200 else 422, bytes.size.toLong())
            call.responseBody.use { it.write(bytes) }
        }
        provider.start()
        try {
            val baseUrl = "http://127.0.0.1:${provider.address.port}/openai/v1"
            val model = "publisher/model"
            val override = TestAiRequest(apiKey = "fixture-key", baseUrl = baseUrl, model = model)
            assertTrue(testConnection(override).success)
            assertEquals(HttpStatusCode.OK, update(UpdateBlogRequest(aiApiKey = "fixture-key", aiBaseUrl = baseUrl, aiModel = model)).status)
            assertTrue(testConnection(TestAiRequest()).success)
            assertEquals(baseUrl, status().baseUrl)

            val otherUrl = "$baseUrl/other"
            assertEquals("Enter an API key for this endpoint", testConnection(TestAiRequest(baseUrl = otherUrl)).error)
            assertEquals(HttpStatusCode.BadRequest, update(UpdateBlogRequest(aiBaseUrl = otherUrl)).status)
            assertEquals(baseUrl, status().baseUrl)
            assertEquals(HttpStatusCode.OK, update(UpdateBlogRequest(aiBaseUrl = "$baseUrl/", aiModel = model)).status)
            assertTrue(testConnection(TestAiRequest()).success)
            assertEquals(HttpStatusCode.OK, update(UpdateBlogRequest(aiApiKey = "", aiBaseUrl = "", aiModel = "")).status)
            assertTrue(!status().isCustom)
        } finally {
            provider.stop(0)
        }
    }

    @Test
    fun relatedPostsRankSharedTagsBeforeRecencyWithoutUnrelatedBackfill(@TempDir tempDir: File) = testApplication {
        application { configureApp(createTestConfig(tempDir), initDb = false, startScheduler = false) }
        val client = createClient { install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) } }
        val token = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("related@test.example", "password123", "Related tester"))
        }.body<AuthResponse>().token
        suspend fun blog(subdomain: String) = client.post("/api/console/blogs") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest(subdomain = subdomain, title = subdomain))
        }.body<BlogDto>()

        suspend fun tag(blogId: Long, slug: String) = client.post("/api/console/blogs/$blogId/tags") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateTagRequest(name = slug, slug = slug))
        }.body<TagDto>().id

        suspend fun post(
            blogId: Long, slug: String, day: Int, tags: List<Long>, status: PostStatus = PostStatus.PUBLISHED,
            language: String = "en", isPage: Boolean = false,
        ) = client.post("/api/console/blogs/$blogId/posts") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreatePostRequest(
                title = slug, slug = slug, status = status, tagIds = tags, languageCode = language, isPage = isPage,
                publishedAt = "2026-10-${day.toString().padStart(2, '0')}T12:00:00Z", contentHtml = "<p>Fixture.</p>"
            ))
        }.also { assertEquals(HttpStatusCode.Created, it.status) }.body<PostDto>()

        val main = blog("related-fixture")
        val other = blog("related-other")
        val architecture = tag(main.id, "architecture")
        val kotlin = tag(main.id, "kotlin")
        val pages = tag(main.id, "pages-only")
        val both = listOf(architecture, kotlin)
        post(main.id, "source", 1, both)
        post(main.id, "older-two", 2, both)
        post(main.id, "newer-two", 3, both)
        post(main.id, "latest-one", 8, listOf(kotlin))
        post(main.id, "draft", 9, both, PostStatus.DRAFT)
        post(main.id, "scheduled", 10, both, PostStatus.SCHEDULED)
        post(main.id, "static-page", 11, both + pages, isPage = true)
        post(main.id, "thai-only", 12, both, language = "th")
        post(main.id, "unrelated", 13, emptyList())
        post(other.id, "other-tenant", 14, listOf(tag(other.id, "architecture"), tag(other.id, "kotlin")))

        val query = "?subdomain=${main.subdomain}"
        suspend fun related(slug: String) = client.get("/api/public/posts/$slug$query")
            .body<PublicPostDetailDto>().relatedPosts.map { it.slug }
        assertEquals(listOf("newer-two", "older-two", "latest-one"), related("source"))
        assertEquals(emptyList(), related("unrelated"))
        assertEquals(listOf("newer-two", "older-two", "source"), related("latest-one"))

        val onlyArchitecture = client.get("/api/public/posts$query&tag=architecture&lang=en")
            .body<PublicPostsResponseDto>().posts.map { it.slug }
        assertEquals(listOf("newer-two", "older-two", "source"), onlyArchitecture)
        val publicTags = client.get("/api/tags$query").body<List<PublicTagDto>>()
        assertEquals(setOf("architecture", "kotlin"), publicTags.map { it.slug }.toSet())

        val sparse = blog("related-sparse")
        val shared = tag(sparse.id, "sparse")
        post(sparse.id, "sparse-source", 1, listOf(shared))
        post(sparse.id, "only-related", 2, listOf(shared))
        post(sparse.id, "not-related", 3, emptyList())
        val sparseRelated = client.get("/api/public/posts/sparse-source?subdomain=${sparse.subdomain}")
            .body<PublicPostDetailDto>().relatedPosts.map { it.slug }
        assertEquals(listOf("only-related"), sparseRelated)
    }

    @Test
    fun publishedSeriesAreOrderedAndTenantScoped(@TempDir tempDir: File) = testApplication {
        application { configureApp(createTestConfig(tempDir), initDb = false, startScheduler = false) }
        val client = createClient { install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) } }
        val token = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("series@test.example", "password123", "Series tester"))
        }.body<AuthResponse>().token
        suspend fun blog(subdomain: String): BlogDto = client.post("/api/console/blogs") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest(subdomain = subdomain, title = subdomain))
        }.body()

        val main = blog("series-fixture")
        val other = blog("different-series-tenant")
        val slug = "beyond-the-code"
        val title = "Beyond the Code"
        val pub = "2026-11-12T18:00:00Z"
        suspend fun create(
            tenant: BlogDto,
            postSlug: String,
            order: Int?,
            publishedAt: String = pub,
            seriesSlug: String? = slug,
            status: PostStatus = PostStatus.PUBLISHED,
            isPage: Boolean = false
        ): PostDto = client.post("/api/console/blogs/${tenant.id}/posts") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreatePostRequest(
                slug = postSlug, title = postSlug, status = status, publishedAt = publishedAt, isPage = isPage,
                contentHtml = if (postSlug == "part-04") "<p>Part 5 is planned.</p>" else "<p>Example article.</p>",
                seriesSlug = seriesSlug, seriesTitle = title.takeIf { seriesSlug != null }, seriesOrder = order,
                scheduledAt = "2099-01-01T00:00:00Z".takeIf { status == PostStatus.SCHEDULED }
            ))
        }.also { assertEquals(HttpStatusCode.Created, it.status) }.body()

        val fourth = create(main, "part-04", 4)
        val first = create(main, "part-01", 1, "2026-11-13T13:00:00Z")
        val tie = create(main, "part-04-earlier", 4, "2026-11-12T14:00:00Z")
        create(main, "appendix", null)
        create(main, "part-05", 5, status = PostStatus.DRAFT)
        create(main, "scheduled-part", 6, status = PostStatus.SCHEDULED)
        create(main, "landing-page", 7, isPage = true)
        create(main, "secret-series-part", 1, seriesSlug = "draft-only", status = PostStatus.DRAFT)
        val ordinary = create(main, "ordinary", null, seriesSlug = null)
        val otherPost = create(other, "other-tenant-part", 4)

        fun seriesUrl(series: String = slug, tenant: BlogDto = main) =
            "/api/public/series/$series?subdomain=${tenant.subdomain}"

        val series = client.get(seriesUrl()).body<PublicSeriesDto>()
        assertEquals(title, series.title)
        assertEquals(listOf("part-01", "part-04-earlier", "part-04", "appendix"), series.posts.map { it.slug })
        assertEquals(listOf(1, 4, 4, null), series.posts.map { it.series?.order })
        assertEquals(listOf("other-tenant-part"), client.get(seriesUrl(tenant = other)).body<PublicSeriesDto>().posts.map { it.slug })
        assertEquals(HttpStatusCode.NotFound, client.get(seriesUrl(series = "draft-only")).status)
        assertEquals(HttpStatusCode.NotFound, client.get(seriesUrl(series = "empty")).status)
        assertEquals(HttpStatusCode.NotFound, client.get("${seriesUrl()}&lang=th").status)

        val detail = client.get("/api/public/posts/part-04?subdomain=${main.subdomain}").body<PublicPostDetailDto>()
        assertEquals(PostSeriesDto(slug, title, 4), detail.series)
        assertEquals("<p>Part 5 is planned.</p>", detail.contentHtml)
        val list = client.get("/api/public/posts?subdomain=${main.subdomain}").body<PublicPostsResponseDto>()
        assertEquals(detail.series, list.posts.first { it.id == fourth.id }.series)
        assertNull(list.posts.first { it.id == ordinary.id }.series)

        fun consolePost(id: Long, tenant: BlogDto = main) = "/api/console/blogs/${tenant.id}/posts/$id"
        suspend fun conflict(postId: Long, order: Int, tenant: BlogDto = main) =
            client.get("${consolePost(postId, tenant)}/series-order-conflict?slug=$slug&order=$order") { bearerAuth(token) }
        assertEquals(mapOf("duplicate" to true), conflict(fourth.id, 4).body<Map<String, Boolean>>())
        assertEquals(mapOf("duplicate" to false), conflict(first.id, 1).body<Map<String, Boolean>>())
        assertEquals(mapOf("duplicate" to false), conflict(otherPost.id, 4, other).body<Map<String, Boolean>>())
        assertEquals(HttpStatusCode.NotFound, conflict(otherPost.id, 4).status)

        suspend fun update(id: Long, request: UpdatePostRequest): PostDto = client.put(consolePost(id)) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(request)
        }.also { assertEquals(HttpStatusCode.OK, it.status) }.body()

        assertEquals(4, update(fourth.id, UpdatePostRequest(isFeatured = true)).seriesOrder)
        val changed = update(tie.id, UpdatePostRequest(seriesSlug = slug, seriesTitle = title, seriesOrder = 2))
        assertEquals(2, changed.seriesOrder)
        val cleared = update(tie.id, UpdatePostRequest(seriesSlug = ""))
        assertNull(cleared.seriesSlug)
        assertNull(cleared.seriesTitle)
        assertNull(cleared.seriesOrder)
        assertEquals(listOf("part-01", "part-04", "appendix"), client.get(seriesUrl()).body<PublicSeriesDto>().posts.map { it.slug })
    }

    @Test
    fun publicContentContract(@TempDir tempDir: File) = testApplication {
        application { configureApp(createTestConfig(tempDir), initDb = false, startScheduler = false) }
        val client = createClient {
            install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) }
        }

        val token = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("content@test.example", "password123", "Content tester"))
        }.body<AuthResponse>().token

        suspend fun createBlog(subdomain: String): BlogDto = client.post("/api/console/blogs") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest(subdomain = subdomain, title = subdomain))
        }.body()

        val blog = createBlog("content-contract")
        val otherBlog = createBlog("content-other")
        val consolePosts = "/api/console/blogs/${blog.id}/posts"
        val title = "Part 1: Topic — Subtitle"
        val html = "<h1>Subtitle: Topic</h1><p>&nbsp;</p><pre><code>code only</code></pre>" +
            "<p>Part 1 of the series Example</p><p><em>Reading Time: ~9 minutes | Focus: Examples</em></p>" +
            "<div><p>Use <strong>plain text</strong> &amp; <code>inline code</code>.</p></div><p>Later paragraph.</p>"
        val manual = "  Manual & unchanged.  "
        val published = "2026-01-02T03:04:05Z"
        val sharedTag = client.post("/api/console/blogs/${blog.id}/tags") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateTagRequest(name = "Content fixture", slug = "content-fixture"))
        }.body<TagDto>()
        suspend fun publish(slug: String, description: String?, content: String): PostDto = client.post(consolePosts) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreatePostRequest(
                title = title, slug = slug, description = description, contentHtml = content,
                status = PostStatus.PUBLISHED, publishedAt = published,
                tagIds = if (slug == "code-only") emptyList() else listOf(sharedTag.id)
            ))
        }.also { assertEquals(HttpStatusCode.Created, it.status) }.body()

        publish("manual", manual, html)
        val auto = publish("auto", "  ", html)
        val noProse = publish("code-only", null, "<pre><code>only code</code></pre>")
        val prose = "Use plain text & inline code."
        val publicList = "/api/public/posts?subdomain=${blog.subdomain}"
        val publicDetail = "/api/public/posts/auto?subdomain=${blog.subdomain}"
        val listResponse = client.get(publicList)
        assertEquals(HttpStatusCode.OK, listResponse.status)
        val list = listResponse.body<PublicPostsResponseDto>()
        val entries = list.posts.associateBy { it.slug }
        assertEquals(mapOf("manual" to manual, "auto" to prose, "code-only" to null), entries.mapValues { it.value.description })
        val listJson = Json.parseToJsonElement(listResponse.bodyAsText()).jsonObject
        assertEquals(setOf("total", "posts"), listJson.keys)
        assertEquals(
            setOf("id", "slug", "title", "description", "isFeatured", "isPage", "featuredImageUrl",
                "publishedAt", "publishedAtFormatted", "readingTimeMinutes", "tags", "languageCode", "series"),
            listJson.getValue("posts").jsonArray.first().jsonObject.keys
        )

        val response = client.get(publicDetail)
        val detail = response.body<PublicPostDetailDto>()
        assertEquals(prose, detail.description)
        assertEquals(manual, client.get("/api/public/posts/manual?subdomain=${blog.subdomain}").body<PublicPostDetailDto>().description)
        assertNull(client.get("/api/public/posts/code-only?subdomain=${blog.subdomain}").body<PublicPostDetailDto>().description)
        assertEquals(html, detail.contentHtml)
        assertEquals(published, detail.publishedAt)
        assertEquals(entries.getValue("auto").readingTimeMinutes, detail.readingTimeMinutes)
        assertEquals(manual, detail.relatedPosts.first { it.slug == "manual" }.description)
        assertEquals(
            setOf("id", "slug", "title", "description", "contentHtml", "contentJson", "isFeatured", "isPage",
                "featuredImageUrl", "canonicalUrl", "publishedAt", "publishedAtFormatted", "readingTimeMinutes",
                "wordCount", "tags", "languageCode", "relatedPosts", "alternateLanguages", "modifiedAt", "series"),
            Json.parseToJsonElement(response.bodyAsText()).jsonObject.keys
        )
        assertTrue(Instant.parse(detail.modifiedAt) > Instant.parse(published))

        val base = client.put("$consolePosts/${auto.id}") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdatePostRequest(isFeatured = true))
        }.body<PostDto>()
        val baseDetail = client.get(publicDetail).body<PublicPostDetailDto>()
        assertEquals(base.updatedAt, baseDetail.modifiedAt)

        val variant = client.put("$consolePosts/${auto.id}/variants/en") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest(title = title, slug = "auto", description = manual))
        }.body<PostVariantDto>()
        val variantDetail = client.get(publicDetail).body<PublicPostDetailDto>()
        assertEquals(variant.updatedAt, variantDetail.modifiedAt)
        assertEquals(manual, variantDetail.description)
        assertEquals(published, variantDetail.publishedAt)
        assertNull(client.get("/api/public/posts?subdomain=${otherBlog.subdomain}").body<PublicPostsResponseDto>().posts.firstOrNull())
        assertEquals(HttpStatusCode.NotFound, client.get("/api/public/posts/auto?subdomain=${otherBlog.subdomain}").status)

        val previewPath = "$consolePosts/content-preview"
        val draft = PostContentPreviewRequest(title, " ", html, "en")
        assertEquals(HttpStatusCode.Unauthorized, client.post(previewPath).status)
        val preview = client.post(previewPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(draft)
        }.body<PostContentPreviewDto>()
        assertEquals(PostContentPreviewDto(prose, true), preview)
        assertNull(client.get("$consolePosts/${noProse.id}") { bearerAuth(token) }.body<PostDto>().variants.single().description)
        assertEquals(manual, client.get(publicDetail).body<PublicPostDetailDto>().description)
    }

    private fun createTestConfig(tempDir: File): AppConfig {
        return AppConfig(
            dbUrl = "jdbc:h2:mem:api_integration_test;DB_CLOSE_DELAY=-1;MODE=PostgreSQL",
            dbUser = "sa",
            dbPass = "",
            dbPoolSize = 5,
            jwtSecret = "very-secure-test-secret-key-32-chars-long",
            jwtIssuer = "blogs-backend-test",
            jwtAudience = "blogs-console-test",
            jwtRealm = "BlogsTest",
            jwtExpirationMs = 3600000L,
            uploadsDir = tempDir.absolutePath,
            baseDomain = "localhost",
            aiApiKey = null,
            aiBaseUrl = "https://openrouter.ai/api/v1",
            aiModel = "google/gemini-2.0-flash-001"
        )
    }

    @Test
    fun testAuthenticationWorkflow(@TempDir tempDir: File) = testApplication {
        val testConfig = createTestConfig(tempDir)
        application {
            configureApp(testConfig, initDb = false, startScheduler = false)
        }

        val client = createClient {
            install(ContentNegotiation) {
                json(Json { ignoreUnknownKeys = true })
            }
        }

        // 1. Register new user
        val registerResponse = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("alice@toppy.dev", "password123", "Alice"))
        }
        assertEquals(HttpStatusCode.Created, registerResponse.status)
        val authResult = registerResponse.body<AuthResponse>()
        assertEquals("alice@toppy.dev", authResult.user.email)
        assertNotNull(authResult.token)

        // 2. Successful Login
        val loginResponse = client.post("/api/auth/login") {
            contentType(ContentType.Application.Json)
            setBody(LoginRequest("alice@toppy.dev", "password123"))
        }
        assertEquals(HttpStatusCode.OK, loginResponse.status)
        val loginResult = loginResponse.body<AuthResponse>()
        val token = loginResult.token
        assertTrue(token.isNotBlank())

        // 3. Failed Login (Wrong password returns 400 Bad Request via StatusPages)
        val failResponse = client.post("/api/auth/login") {
            contentType(ContentType.Application.Json)
            setBody(LoginRequest("alice@toppy.dev", "wrong-password"))
        }
        assertEquals(HttpStatusCode.BadRequest, failResponse.status)

        // 4. Authenticated /me endpoint
        val meResponse = client.get("/api/auth/me") {
            header(HttpHeaders.Authorization, "Bearer $token")
        }
        assertEquals(HttpStatusCode.OK, meResponse.status)
        val meUser = meResponse.body<UserDto>()
        assertEquals("alice@toppy.dev", meUser.email)

        // 5. Unauthenticated /me endpoint
        val unauthResponse = client.get("/api/auth/me")
        assertEquals(HttpStatusCode.Unauthorized, unauthResponse.status)
    }

    @Test
    fun testPostCrudSeoAndOgPreviewWorkflow(@TempDir tempDir: File) = testApplication {
        val testConfig = createTestConfig(tempDir)
        application {
            configureApp(testConfig, initDb = false, startScheduler = false)
        }

        val client = createClient {
            install(ContentNegotiation) {
                json(Json { ignoreUnknownKeys = true })
            }
        }

        // 1. Register and get token
        val regRes = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("author@toppy.dev", "password123", "Author"))
        }
        val token = regRes.body<AuthResponse>().token

        // 2. Create Blog owned by user
        val createBlogRes = client.post("/api/console/blogs") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest(subdomain = "author-blog", title = "Author Blog"))
        }
        assertEquals(HttpStatusCode.Created, createBlogRes.status)
        val createdBlog = createBlogRes.body<BlogDto>()
        val blogId = createdBlog.id
        assertEquals(testConfig.baseDomain, createdBlog.publicBaseDomain)
        val storedBlog = client.get("/api/console/blogs/$blogId") { bearerAuth(token) }.body<BlogDto>()
        assertEquals(testConfig.baseDomain, storedBlog.publicBaseDomain)

        // 3. Create Post
        val createPostRes = client.post("/api/console/blogs/$blogId/posts") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(
                CreatePostRequest(
                    title = "Integration Test Post",
                    slug = "integration-test-post",
                    languageCode = "en",
                    isFeatured = false,
                    isPage = false
                )
            )
        }
        assertEquals(HttpStatusCode.Created, createPostRes.status)
        val createdPost = createPostRes.body<PostDto>()
        val postId = createdPost.id

        // 4. Update Post Variant to PUBLISHED
        val updateVariantRes = client.put("/api/console/blogs/$blogId/posts/$postId/variants/en") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(
                UpdateVariantRequest(
                    slug = "integration-test-post",
                    title = "Integration Test Post",
                    description = "A well-tested post for verification",
                    contentJson = "{}",
                    contentHtml = "<p>Integration test post content body.</p>",
                    status = PostStatus.PUBLISHED
                )
            )
        }
        assertEquals(HttpStatusCode.OK, updateVariantRes.status)
        val variant = updateVariantRes.body<PostVariantDto>()
        assertEquals("integration-test-post", variant.slug)
        assertEquals(PostStatus.PUBLISHED, variant.status)

        // 5. Update Canonical URL on Post Base Settings
        val updateBaseRes = client.put("/api/console/blogs/$blogId/posts/$postId") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(
                UpdatePostRequest(
                    isFeatured = true,
                    canonicalUrl = "https://external.dev/original-article"
                )
            )
        }
        assertEquals(HttpStatusCode.OK, updateBaseRes.status)
        val updatedPost = updateBaseRes.body<PostDto>()
        assertTrue(updatedPost.isFeatured)
        assertEquals("https://external.dev/original-article", updatedPost.canonicalUrl)

        // 6. Test Real-time OG Card Preview endpoint (Drafts / Published)
        val ogPreviewRes = client.get("/api/console/blogs/$blogId/posts/$postId/og-preview?language=en") {
            header(HttpHeaders.Authorization, "Bearer $token")
        }
        assertEquals(HttpStatusCode.OK, ogPreviewRes.status)
        assertEquals("image/svg+xml", ogPreviewRes.contentType()?.withoutParameters()?.toString())
        val svgBody = ogPreviewRes.bodyAsText()
        assertTrue(svgBody.contains("<svg"), "OG Preview should return valid SVG card")
        assertTrue(svgBody.contains("Integration Test Post"), "OG Preview SVG should contain post title")

        // 7. Test Public RSS Feed Delivery
        val feedRes = client.get("/rss.xml") {
            header(HttpHeaders.Host, "author-blog.localhost")
        }
        assertEquals(HttpStatusCode.OK, feedRes.status)
        val feedBody = feedRes.bodyAsText()
        assertTrue(feedBody.contains("<feed xmlns=\"http://www.w3.org/2005/Atom\">"))
        assertTrue(feedBody.contains("Integration Test Post"))

        // 8. Test Public Sitemap Delivery
        val sitemapRes = client.get("/sitemap.xml") {
            header(HttpHeaders.Host, "author-blog.localhost")
        }
        assertEquals(HttpStatusCode.OK, sitemapRes.status)
        val sitemapBody = sitemapRes.bodyAsText()
        assertTrue(sitemapBody.contains("<urlset xmlns="))
        assertTrue(sitemapBody.contains("integration-test-post"))

        // 9. Test Public Search Delivery
        val searchRes = client.get("/api/search?q=Integration") {
            header(HttpHeaders.Host, "author-blog.localhost")
        }
        assertEquals(HttpStatusCode.OK, searchRes.status)
        val searchResults = searchRes.body<SearchResponseDto>()
        assertTrue(searchResults.results.isNotEmpty())
        assertEquals("Integration Test Post", searchResults.results[0].title)

        // 10. Test Public Post HTML Page Render
        val postHtmlRes = client.get("/integration-test-post") {
            header(HttpHeaders.Host, "author-blog.localhost")
        }
        assertEquals(HttpStatusCode.OK, postHtmlRes.status)
        val postHtml = postHtmlRes.bodyAsText()
        assertTrue(postHtml.contains("Integration Test Post"))
        assertEquals(1, Regex("id=\"newsletter-form\"").findAll(postHtml).count())
        assertTrue(!postHtml.contains("comment-author-website"))

        val withoutEmail = client.post("/api/comments") {
            header(HttpHeaders.Host, "author-blog.localhost")
            contentType(ContentType.Application.Json)
            setBody("""{"postId":$postId,"authorName":"Reader","content":"Thanks for the post."}""")
        }
        assertEquals(HttpStatusCode.Created, withoutEmail.status)
        val pendingComment = withoutEmail.body<CreateCommentResponse>().comment
        assertEquals("", pendingComment.authorEmail)
        assertEquals("PENDING", pendingComment.status.name)

        val listing = client.get("/") {
            header(HttpHeaders.Host, "author-blog.localhost")
        }.bodyAsText()
        assertTrue(listing.contains("class=\"reader-newsletter\""))
        assertEquals(1, Regex("id=\"newsletter-form\"").findAll(listing).count())

        // 11. Test Custom Domain Configuration & DNS Verification
        val updateDomainRes = client.put("/api/console/blogs/$blogId") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(UpdateBlogRequest(customDomain = "testblog.localhost"))
        }
        assertEquals(HttpStatusCode.OK, updateDomainRes.status)

        val verifyDomainRes = client.post("/api/console/blogs/$blogId/domain/verify") {
            header(HttpHeaders.Authorization, "Bearer $token")
        }
        assertEquals(HttpStatusCode.OK, verifyDomainRes.status)
        val verifyResult = verifyDomainRes.body<VerifyDomainResponse>()
        assertTrue(verifyResult.verified)
        assertEquals(DnsStatus.VERIFIED, verifyResult.dnsStatus)
        assertTrue(verifyResult.sslReady)
        assertEquals("ACTIVE", verifyResult.sslStatus)

        // 12. Test Caddy On-Demand TLS Internal Hook (/api/internal/check-domain)
        val checkSubdomainRes = client.get("/api/internal/check-domain?domain=author-blog")
        assertEquals(HttpStatusCode.OK, checkSubdomainRes.status)

        val checkVerifiedCustomDomainRes = client.get("/api/internal/check-domain?domain=testblog.localhost")
        assertEquals(HttpStatusCode.OK, checkVerifiedCustomDomainRes.status)

        val checkUnknownDomainRes = client.get("/api/internal/check-domain?domain=completely-unknown-domain.com")
        assertEquals(HttpStatusCode.NotFound, checkUnknownDomainRes.status)

        // 13. Test Public Headless Posts List (/api/public/posts)
        val publicPostsRes = client.get("/api/public/posts?subdomain=author-blog")
        assertEquals(HttpStatusCode.OK, publicPostsRes.status)
        val publicPosts = publicPostsRes.body<PublicPostsResponseDto>()
        assertTrue(publicPosts.total > 0)
        assertEquals("integration-test-post", publicPosts.posts[0].slug)
        assertEquals("Integration Test Post", publicPosts.posts[0].title)
        assertTrue(publicPosts.posts[0].isFeatured)

        // 14. Test Public Headless Post Detail (/api/public/posts/{slug})
        val publicPostDetailRes = client.get("/api/public/posts/integration-test-post?subdomain=author-blog")
        assertEquals(HttpStatusCode.OK, publicPostDetailRes.status)
        val postDetail = publicPostDetailRes.body<PublicPostDetailDto>()
        assertEquals("integration-test-post", postDetail.slug)
        assertEquals("Integration Test Post", postDetail.title)
        assertTrue(postDetail.contentHtml.contains("Integration test post content body"))
        assertEquals("https://external.dev/original-article", postDetail.canonicalUrl)
        assertNotNull(postDetail.relatedPosts)

        // 15. Create a second published post with backdated publishedAt
        val backdatedTime = "2024-01-15T10:00:00Z"
        val post2Res = client.post("/api/console/blogs/$blogId/posts") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(CreatePostRequest(
                title = "Related Architecture Post",
                slug = "related-architecture-post",
                status = PostStatus.PUBLISHED,
                publishedAt = backdatedTime,
                contentHtml = "<p>Deep dive into microservices and event-driven architecture patterns.</p>"
            ))
        }
        assertEquals(HttpStatusCode.Created, post2Res.status)
        val post2 = post2Res.body<PostDto>()
        assertEquals(backdatedTime, post2.variants.first().publishedAt)
        assertTrue(post2.variants.first().wordCount > 0)
        assertTrue(post2.variants.first().readingTimeMinutes >= 1)

        // Without shared tags there should be no recency backfill.
        val postDetailWithRelated = client.get("/api/public/posts/integration-test-post?subdomain=author-blog").body<PublicPostDetailDto>()
        assertTrue(postDetailWithRelated.relatedPosts.isEmpty())

        // 16. Test Tag Creation with Color and Update
        val createTagRes = client.post("/api/console/blogs/$blogId/tags") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(CreateTagRequest(name = "Kotlin", slug = "kotlin", color = "#7F52FF"))
        }
        assertEquals(HttpStatusCode.Created, createTagRes.status)
        val createdTag = createTagRes.body<TagDto>()
        assertEquals("#7F52FF", createdTag.color)

        val updateTagRes = client.put("/api/console/blogs/$blogId/tags/${createdTag.id}") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(UpdateTagRequest(color = "#3B82F6"))
        }
        assertEquals(HttpStatusCode.OK, updateTagRes.status)
        val updatedTag = updateTagRes.body<TagDto>()
        assertEquals("#3B82F6", updatedTag.color)

        // 17. Test Post Duplicate Endpoint (/api/console/blogs/{blogId}/posts/{postId}/duplicate)
        val duplicateRes = client.post("/api/console/blogs/$blogId/posts/$postId/duplicate") {
            header(HttpHeaders.Authorization, "Bearer $token")
        }
        assertEquals(HttpStatusCode.Created, duplicateRes.status)
        val duplicatedPost = duplicateRes.body<PostDto>()
        assertTrue(duplicatedPost.variants.first().title.contains("(Copy)"))
        assertEquals(PostStatus.DRAFT, duplicatedPost.variants.first().status)
    }

    @Test
    fun `test supported languages validation enforces EN and TH only`() = testApplication {
        val tempDir = File.createTempFile("blogs_lang_test", "").apply {
            delete()
            mkdirs()
        }
        val config = createTestConfig(tempDir)
        application {
            configureApp(config, initDb = false, startScheduler = false)
        }
        val client = createClient {
            install(ContentNegotiation) {
                json(Json { ignoreUnknownKeys = true })
            }
        }

        // Register and login
        val regRes = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest(name = "Lang User", email = "lang@test.com", password = "password123"))
        }
        val token = regRes.body<AuthResponse>().token

        // 1. Creating blog with defaultLanguage = 'th' should succeed
        val blogThRes = client.post("/api/console/blogs") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest(subdomain = "thai-blog", title = "Thai Blog", defaultLanguage = "th"))
        }
        assertEquals(HttpStatusCode.Created, blogThRes.status)
        val blogThId = blogThRes.body<BlogDto>().id
        assertEquals("th", blogThRes.body<BlogDto>().defaultLanguage)

        // 2. Creating blog with unsupported language 'ja' should fail 400
        val blogJaRes = client.post("/api/console/blogs") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest(subdomain = "japanese-blog", title = "Japanese Blog", defaultLanguage = "ja"))
        }
        assertEquals(HttpStatusCode.BadRequest, blogJaRes.status)

        // 3. Updating blog defaultLanguage to unsupported language 'es' should fail 400
        val blogUpdateRes = client.put("/api/console/blogs/$blogThId") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(UpdateBlogRequest(defaultLanguage = "es"))
        }
        assertEquals(HttpStatusCode.BadRequest, blogUpdateRes.status)

        // 4. Updating blog defaultLanguage to supported 'en' should succeed
        val blogUpdateEnRes = client.put("/api/console/blogs/$blogThId") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(UpdateBlogRequest(defaultLanguage = "en"))
        }
        assertEquals(HttpStatusCode.OK, blogUpdateEnRes.status)
        assertEquals("en", blogUpdateEnRes.body<BlogDto>().defaultLanguage)

        // 5. Creating post with supported language 'th' should succeed
        val postThRes = client.post("/api/console/blogs/$blogThId/posts") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(
                CreatePostRequest(
                    title = "บทความภาษาไทย",
                    slug = "thai-post",
                    languageCode = "th",
                    contentHtml = "<p>สวัสดีชาวโลก</p>",
                    contentJson = "{}"
                )
            )
        }
        assertEquals(HttpStatusCode.Created, postThRes.status)
        val createdPost = postThRes.body<PostDto>()
        assertEquals("th", createdPost.variants.first().languageCode)

        // 6. Creating post with unsupported language 'de' should fail 400
        val postDeRes = client.post("/api/console/blogs/$blogThId/posts") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(
                CreatePostRequest(
                    title = "German Post",
                    slug = "german-post",
                    languageCode = "de",
                    contentHtml = "<p>Hallo Welt</p>",
                    contentJson = "{}"
                )
            )
        }
        assertEquals(HttpStatusCode.BadRequest, postDeRes.status)

        // 7. Adding supported variant 'en' to post should succeed
        val addEnRes = client.put("/api/console/blogs/$blogThId/posts/${createdPost.id}/variants/en") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(
                UpdateVariantRequest(
                    title = "English Counterpart",
                    slug = "english-counterpart",
                    contentHtml = "<p>Hello world in English</p>",
                    contentJson = "{}"
                )
            )
        }
        assertEquals(HttpStatusCode.OK, addEnRes.status)
        assertEquals("en", addEnRes.body<PostVariantDto>().languageCode)

        // 8. Adding unsupported variant 'fr' should fail 400
        val addFrRes = client.put("/api/console/blogs/$blogThId/posts/${createdPost.id}/variants/fr") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(
                UpdateVariantRequest(
                    title = "French Counterpart",
                    slug = "french-counterpart",
                    contentHtml = "<p>Bonjour le monde</p>",
                    contentJson = "{}"
                )
            )
        }
        assertEquals(HttpStatusCode.BadRequest, addFrRes.status)

        // 9. Publish both variants and verify alternateLanguages in PublicPostDetailDto
        val pubThRes = client.put("/api/console/blogs/$blogThId/posts/${createdPost.id}/variants/th") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(
                UpdateVariantRequest(
                    title = "บทความภาษาไทย",
                    slug = "thai-post",
                    status = PostStatus.PUBLISHED
                )
            )
        }
        assertEquals(HttpStatusCode.OK, pubThRes.status)

        val pubEnRes = client.put("/api/console/blogs/$blogThId/posts/${createdPost.id}/variants/en") {
            header(HttpHeaders.Authorization, "Bearer $token")
            contentType(ContentType.Application.Json)
            setBody(
                UpdateVariantRequest(
                    title = "English Counterpart",
                    slug = "english-counterpart",
                    status = PostStatus.PUBLISHED
                )
            )
        }
        assertEquals(HttpStatusCode.OK, pubEnRes.status)

        val publicThDetail = client.get("/api/public/posts/thai-post?subdomain=thai-blog").body<PublicPostDetailDto>()
        assertEquals(2, publicThDetail.alternateLanguages.size)
        assertEquals("en", publicThDetail.alternateLanguages[0].languageCode)
        assertEquals("english-counterpart", publicThDetail.alternateLanguages[0].slug)
        assertEquals("th", publicThDetail.alternateLanguages[1].languageCode)
        assertEquals("thai-post", publicThDetail.alternateLanguages[1].slug)

        // 10. Verify Console Post List returns PostListItemDto with variants tracking (no post duplication)
        val listRes = client.get("/api/console/blogs/$blogThId/posts") {
            header(HttpHeaders.Authorization, "Bearer $token")
        }
        assertEquals(HttpStatusCode.OK, listRes.status)
        val listPosts = listRes.body<List<PostListItemDto>>()
        assertEquals(1, listPosts.size, "Post should not be duplicated across multiple variants in post list")
        val postItem = listPosts.first()
        assertEquals(createdPost.id, postItem.id)
        assertEquals(2, postItem.variants.size, "Variants list should contain both EN and TH variants")
        assertTrue(postItem.variants.any { it.languageCode == "th" && it.status == PostStatus.PUBLISHED })
        assertTrue(postItem.variants.any { it.languageCode == "en" && it.status == PostStatus.PUBLISHED })
    }
}
