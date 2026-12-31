package com.app

import com.app.api.dto.*
import com.app.config.AppConfig
import com.app.domain.model.*
import com.app.infrastructure.database.DatabaseFactory
import com.app.infrastructure.database.DatabaseFactory.dbQuery
import com.app.service.AiTranslationResult
import com.app.service.BlogService
import com.app.service.ExportService
import com.app.service.ImportService
import com.app.service.PostService
import com.app.service.PublicationSlugPolicy
import com.app.service.RevisionService
import com.app.service.SchedulerService
import com.app.service.TagService
import com.app.service.WritingFeedback
import com.app.service.WritingFeedbackRequest
import com.app.service.WritingProfile
import com.app.service.WritingProfileState
import com.app.service.WritingSourcesRequest
import com.sun.net.httpserver.HttpServer
import io.ktor.client.call.*
import io.ktor.client.plugins.contentnegotiation.*
import io.ktor.client.request.*
import io.ktor.client.statement.*
import io.ktor.http.*
import io.ktor.serialization.kotlinx.json.*
import io.ktor.server.testing.*
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.jetbrains.exposed.sql.*
import org.jetbrains.exposed.sql.SqlExpressionBuilder.eq
import org.jetbrains.exposed.sql.SqlExpressionBuilder.inList
import org.jetbrains.exposed.sql.transactions.TransactionManager
import org.jetbrains.exposed.sql.transactions.transaction
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.junit.jupiter.api.BeforeAll
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.io.File
import java.io.ByteArrayInputStream
import java.net.InetSocketAddress
import java.time.Duration
import java.time.Instant
import java.util.UUID
import java.util.concurrent.atomic.AtomicReference
import java.util.zip.ZipInputStream
import kotlin.test.assertEquals
import kotlin.test.assertFalse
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
                    PostRevisions,
                    WritingProfiles
                )
            }
        }
    }

    @Test
    fun concurrentPublicCreatesClaimSlugOnceOnPostgres(@TempDir tempDir: File) {
        val url = System.getenv("TOPLOG_TEST_POSTGRES_URL")
        assumeTrue(url != null, "Set TOPLOG_TEST_POSTGRES_URL to an isolated PostgreSQL database")
        val previousDatabase = TransactionManager.defaultDatabase
        try {
            DatabaseFactory.init(createTestConfig(tempDir).copy(
                dbUrl = requireNotNull(url),
                dbUser = System.getenv("TOPLOG_TEST_POSTGRES_USER") ?: "postgres",
                dbPass = System.getenv("TOPLOG_TEST_POSTGRES_PASSWORD").orEmpty()
            ))
            runBlocking {
                val suffix = UUID.randomUUID().toString().take(8)
                val owner = transaction {
                    Users.insert {
                        it[email] = "slug-race-$suffix@example.test"
                        it[name] = "Slug race"
                        it[passwordHash] = "local-fixture"
                    }[Users.id].value
                }
                val blogService = BlogService()
                val blog = blogService.createBlog(owner, CreateBlogRequest("slug-race-$suffix", "Slug race"))
                val otherBlog = blogService.createBlog(owner, CreateBlogRequest("slug-other-$suffix", "Other blog"))
                val postService = PostService()
                val request = CreatePostRequest("Concurrent story", "concurrent-story", status = PostStatus.PUBLISHED)
                val locked = CompletableDeferred<Unit>()
                val release = CompletableDeferred<Unit>()
                val holder = async {
                    dbQuery {
                        PublicationSlugPolicy.lockBlog(blog.id)
                        locked.complete(Unit)
                        release.await()
                    }
                }
                try {
                    withTimeout(10_000) { locked.await() }
                    val writers = List(2) { async { runCatching { postService.createPost(blog.id, request, owner) } } }
                    // Ensure both requests are actually waiting for the same blog lock before either can insert.
                    withTimeout(10_000) {
                        do {
                            val waiting = transaction {
                                exec("""
                                    SELECT count(*) FROM pg_stat_activity
                                    WHERE datname = current_database() AND pid <> pg_backend_pid()
                                    AND wait_event_type = 'Lock' AND query ILIKE '%blogs%FOR UPDATE%'
                                """.trimIndent()) { row ->
                                    check(row.next())
                                    row.getInt(1)
                                } ?: 0
                            }
                            if (waiting < 2) delay(25)
                        } while (waiting < 2)
                    }
                    release.complete(Unit)
                    val results = withTimeout(10_000) { writers.awaitAll() }
                    assertEquals(1, results.count { it.isSuccess })
                    val conflict = results.single { it.isFailure }.exceptionOrNull()
                    assertTrue(conflict is IllegalArgumentException)
                    assertEquals("This URL is already in use. Choose another slug.", conflict.message)
                    assertEquals(request.slug, postService.createPost(otherBlog.id, request, owner).variants.single().slug)
                } finally {
                    release.complete(Unit)
                    holder.join()
                }
            }
        } finally {
            TransactionManager.defaultDatabase = previousDatabase
            DatabaseFactory.close()
        }
    }

    @Test
    fun fullMarkdownBackupRoundTripsPostSubtitles(@TempDir tempDir: File) = testApplication {
        application { configureApp(createTestConfig(tempDir), initDb = false, startScheduler = false) }
        val client = createClient { install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) } }
        val token = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("subtitle-backup@example.test", "password123", "Subtitle backup"))
        }.body<AuthResponse>().token
        val blog = client.post("/api/console/blogs") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest("subtitle-backup", "Subtitle backup"))
        }.body<BlogDto>()
        val subtitle = "A \"quoted\" subtitle\nwith another line"
        client.post("/api/console/blogs/${blog.id}/posts") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreatePostRequest(
                title = "Backup story",
                slug = "backup-story",
                subtitle = subtitle,
                contentHtml = "<p>Backup body</p>",
                status = PostStatus.PUBLISHED
            ))
        }.also { assertEquals(HttpStatusCode.Created, it.status) }

        val postService = PostService()
        val archive = ExportService(BlogService(), postService).generateExportZip(blog.id)
        val markdown = ZipInputStream(ByteArrayInputStream(archive)).use { zip ->
            var entry = zip.nextEntry
            var result: String? = null
            while (entry != null) {
                if (entry.name == "posts/en/backup-story.md") {
                    result = zip.readBytes().toString(Charsets.UTF_8)
                    break
                }
                entry = zip.nextEntry
            }
            requireNotNull(result)
        }
        assertTrue(markdown.contains("subtitle: \"A \\\"quoted\\\" subtitle\\nwith another line\""))

        val restoreBlog = client.post("/api/console/blogs") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest("subtitle-backup-restore", "Subtitle backup restore"))
        }.body<BlogDto>()
        val imported = ImportService(postService, TagService()).importMarkdownBundle(
            blogId = restoreBlog.id,
            inputStream = ByteArrayInputStream(markdown.toByteArray(Charsets.UTF_8)),
            isZip = false,
            defaultLanguage = blog.defaultLanguage,
            fallbackFilename = "backup-story.md"
        )

        assertTrue(imported.success)
        assertEquals(1, imported.importedPostsCount)
        val subtitles = transaction {
            (Posts innerJoin PostVariants).selectAll()
                .where { (Posts.blogId eq restoreBlog.id) and (PostVariants.title eq "Backup story") }
                .map { it[PostVariants.subtitle] }
        }
        assertEquals(listOf(subtitle), subtitles)
    }

    @Test
    fun scheduledVariantsRequireValidFutureInstants(@TempDir tempDir: File) = testApplication {
        application { configureApp(createTestConfig(tempDir), initDb = false, startScheduler = false) }
        val client = createClient { install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) } }
        val token = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("scheduled-validation@example.test", "password123", "Schedule Validation"))
        }.body<AuthResponse>().token
        val blog = client.post("/api/console/blogs") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest("schedule-validation", "Schedule Validation"))
        }.body<BlogDto>()
        val postsPath = "/api/console/blogs/${blog.id}/posts"

        suspend fun create(request: CreatePostRequest) = client.post(postsPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(request)
        }

        val missingTime = create(CreatePostRequest("Missing", "missing-scheduled-time", status = PostStatus.SCHEDULED))
        val malformedTime = create(CreatePostRequest(
            "Malformed", "malformed-scheduled-time", status = PostStatus.SCHEDULED, scheduledAt = "not-an-instant"
        ))
        val pastTime = create(CreatePostRequest(
            "Past", "past-scheduled-time", status = PostStatus.SCHEDULED,
            scheduledAt = Instant.now().minusSeconds(60).toString()
        ))
        assertEquals(HttpStatusCode.BadRequest, missingTime.status)
        assertEquals(HttpStatusCode.BadRequest, malformedTime.status)
        assertEquals(HttpStatusCode.BadRequest, pastTime.status)

        val afterRejections = client.get(postsPath) { bearerAuth(token) }.body<List<PostListItemDto>>()
        assertTrue(afterRejections.isEmpty())
        for (slug in listOf("missing-scheduled-time", "malformed-scheduled-time", "past-scheduled-time")) {
            val published = create(CreatePostRequest("Later publish", slug, status = PostStatus.PUBLISHED))
            assertEquals(HttpStatusCode.Created, published.status)
            val variant = published.body<PostDto>().variants.single()
            assertEquals(slug, variant.slug)
            assertEquals(PostStatus.PUBLISHED, variant.status)
        }

        val updateDraft = create(CreatePostRequest("Update validation", "update-schedule-validation")).body<PostDto>()
        suspend fun scheduleUpdate(scheduledAt: String?) = client.put("$postsPath/${updateDraft.id}/variants/en") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest(
                "Update validation", "update-schedule-validation",
                status = PostStatus.SCHEDULED, scheduledAt = scheduledAt
            ))
        }
        assertEquals(HttpStatusCode.BadRequest, scheduleUpdate(null).status)
        assertEquals(HttpStatusCode.BadRequest, scheduleUpdate("not-an-instant").status)
        assertEquals(HttpStatusCode.BadRequest, scheduleUpdate(Instant.now().minusSeconds(60).toString()).status)
        assertEquals(HttpStatusCode.OK, scheduleUpdate(Instant.now().plusSeconds(3600).toString()).status)
    }

    @Test
    fun legacyScheduledSlugConflictIsVisibleAndCanBeResolvedBeforePublishing(@TempDir tempDir: File) = testApplication {
        application { configureApp(createTestConfig(tempDir), initDb = false, startScheduler = false) }
        val client = createClient { install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) } }
        val token = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("legacy-slug-review@example.test", "password123", "Legacy Slug Review"))
        }.body<AuthResponse>().token
        val blog = client.post("/api/console/blogs") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest("legacy-slug-review", "Legacy Slug Review"))
        }.body<BlogDto>()
        val postsPath = "/api/console/blogs/${blog.id}/posts"
        val createdPosts = (1..2).map { index ->
            client.post(postsPath) {
                bearerAuth(token)
                contentType(ContentType.Application.Json)
                setBody(CreatePostRequest("Legacy scheduled story $index", "legacy-draft-$index"))
            }.body<PostDto>()
        }
        val dueAt = Instant.now().minusSeconds(60)
        val dueVariantIds = mutableListOf<Long>()
        transaction {
            for (post in createdPosts) {
                val variantId = PostVariants.selectAll()
                    .where { (PostVariants.postId eq post.id) and (PostVariants.languageCode eq "en") }
                    .single()[PostVariants.id].value
                PostVariants.update({ PostVariants.id eq variantId }) {
                    it[PostVariants.slug] = "legacy-shared-url"
                    it[PostVariants.status] = PostStatus.SCHEDULED.name
                    it[PostVariants.scheduledAt] = dueAt
                    it[PostVariants.updatedAt] = dueAt
                }
                dueVariantIds += variantId
            }
        }

        suspend fun listPosts() = client.get(postsPath) { bearerAuth(token) }.body<List<PostListItemDto>>()
        val conflictingClaims = listPosts().flatMap { it.variants }
            .filter { it.slug == "legacy-shared-url" && it.status == PostStatus.SCHEDULED }
        assertEquals(2, conflictingClaims.size)

        val postToFix = client.get("$postsPath/${createdPosts.first().id}") {
            bearerAuth(token)
        }.body<PostDto>()
        val scheduledVariant = postToFix.variants.single()
        val newSchedule = Instant.now().plusSeconds(3600).toString()
        val resolved = client.put("$postsPath/${postToFix.id}/variants/en") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest(
                title = scheduledVariant.title,
                slug = "resolved-legacy-url",
                status = PostStatus.SCHEDULED,
                scheduledAt = newSchedule,
                studioVersion = StudioVersion(scheduledVariant.updatedAt)
            ))
        }
        assertEquals(HttpStatusCode.OK, resolved.status)
        val claimsAfterResolution = listPosts().flatMap { it.variants }
            .filter { it.status == PostStatus.SCHEDULED }
            .groupBy { it.slug }
        assertTrue(claimsAfterResolution.values.none { it.size > 1 })

        transaction {
            PostVariants.update({ PostVariants.id eq dueVariantIds.first() }) {
                it[PostVariants.scheduledAt] = dueAt
            }
        }
        val scheduler = SchedulerService(revisionService = RevisionService(), pollIntervalMs = 60_000L)
        assertEquals(2, scheduler.publishDuePosts(blog.id))
        val publishedDueIds = transaction {
            PostVariants.selectAll()
                .where { PostVariants.id inList dueVariantIds }
                .filter { it[PostVariants.status] == PostStatus.PUBLISHED.name }
                .map { it[PostVariants.id].value }
        }
        assertEquals(2, publishedDueIds.size)
        val resolvedPost = client.get("$postsPath/${postToFix.id}") { bearerAuth(token) }.body<PostDto>()
        assertEquals("resolved-legacy-url", resolvedPost.variants.single().slug)
        assertEquals(PostStatus.PUBLISHED, resolvedPost.variants.single().status)
    }

    @Test
    fun studioReviewChecksPublicSlugSharedSettingsAndPrivateHistory(@TempDir tempDir: File) = testApplication {
        application { configureApp(createTestConfig(tempDir), initDb = false, startScheduler = false) }
        val client = createClient { install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) } }
        val token = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("studio-review@example.test", "password123", "Studio Review"))
        }.body<AuthResponse>().token
        val blog = client.post("/api/console/blogs") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest("studio-review", "Studio Review"))
        }.body<BlogDto>()
        val postsPath = "/api/console/blogs/${blog.id}/posts"
        suspend fun create(slug: String) = client.post(postsPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreatePostRequest("Story", slug))
        }.body<PostDto>()
        suspend fun save(post: PostDto, update: UpdateVariantRequest) = client.put("$postsPath/${post.id}/variants/en") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(update)
        }
        val first = create("shared-url")
        val competingDraft = create("shared-url")
        val initial = save(first, UpdateVariantRequest(
            "Original", "shared-url", contentHtml = "<p>Original</p>", status = PostStatus.PUBLISHED,
            studioVersion = StudioVersion(first.variants.single().updatedAt)
        )).body<PostVariantDto>()
        val duplicate = save(competingDraft, UpdateVariantRequest(
            "Duplicate", "shared-url", status = PostStatus.PUBLISHED,
            studioVersion = StudioVersion(competingDraft.variants.single().updatedAt)
        ))
        assertEquals(HttpStatusCode.BadRequest, duplicate.status)
        val reserved = save(competingDraft, UpdateVariantRequest(
            "Reserved", "search", status = PostStatus.PUBLISHED,
            studioVersion = StudioVersion(competingDraft.variants.single().updatedAt)
        ))
        assertEquals(HttpStatusCode.BadRequest, reserved.status)
        assertTrue(reserved.bodyAsText().contains("reserved"))

        val live = save(first, UpdateVariantRequest(
            "Latest", "shared-url", contentHtml = "<p>Latest</p>", status = PostStatus.PUBLISHED,
            studioVersion = StudioVersion(initial.updatedAt)
        )).body<PostVariantDto>()
        val historyPath = "$postsPath/${first.id}/variants/EN/revisions"
        val revision = client.get(historyPath) { bearerAuth(token) }.body<List<PostRevisionDto>>()
            .single { it.title == "Original" }
        val pending = StudioDraftContent("Private work", "private-url", "Private SEO", "{}", "<p>Private work</p>")
        val savedDraft = client.put("$postsPath/${first.id}/variants/en/studio-draft") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(StudioDraftRequest(StudioVersion(live.updatedAt), pending))
        }.body<StudioDraftDto>()
        val restored = client.post("$historyPath/${revision.id}/studio-restore") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(StudioVersion(live.updatedAt, savedDraft.revision))
        }.body<PostVariantDto>()
        assertEquals("<p>Latest</p>", restored.contentHtml)
        assertEquals("<p>Original</p>", restored.studioDraft?.content?.contentHtml)
        val publicUrl = "/api/public/posts/shared-url?subdomain=studio-review"
        assertEquals("<p>Latest</p>", client.get(publicUrl).body<PublicPostDetailDto>().contentHtml)
        val firstSchedule = Instant.now().plusSeconds(3600).toString()
        val blockedSchedule = save(first, UpdateVariantRequest(
            "Do not replace the live story", "shared-url", status = PostStatus.SCHEDULED,
            scheduledAt = firstSchedule, studioVersion = StudioVersion(live.updatedAt, restored.studioDraft!!.revision)
        ))
        assertEquals(HttpStatusCode.BadRequest, blockedSchedule.status)
        assertEquals("<p>Latest</p>", client.get(publicUrl).body<PublicPostDetailDto>().contentHtml)
        assertTrue(client.get("/shared-url") {
            header(HttpHeaders.Host, "studio-review.localhost")
        }.bodyAsText().contains("<p>Latest</p>"))
        val archived = client.get(historyPath) { bearerAuth(token) }.body<List<PostRevisionDto>>()
            .single { it.studioContent == pending }
        val restoredPrivate = client.post("$historyPath/${archived.id}/studio-restore") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(StudioVersion(live.updatedAt, restored.studioDraft!!.revision))
        }.body<PostVariantDto>()
        assertEquals(pending, restoredPrivate.studioDraft?.content)
        assertEquals("<p>Latest</p>", client.get(publicUrl).body<PublicPostDetailDto>().contentHtml)

        val thaiPath = "$postsPath/${first.id}/variants/th"
        suspend fun saveThai(update: UpdateVariantRequest) = client.put(thaiPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(update)
        }
        val thai = saveThai(UpdateVariantRequest("ฉบับแปล", "thai-story", status = PostStatus.DRAFT)).body<PostVariantDto>()
        val oldCover = UpdatePostRequest(featuredImageUrl = "https://images.example.test/old.jpg")
        val newCover = UpdatePostRequest(featuredImageUrl = "https://images.example.test/new.jpg")
        val blockedAutosave = saveThai(UpdateVariantRequest(
            "ฉบับแปล", "thai-story", status = PostStatus.DRAFT, studioVersion = StudioVersion(thai.updatedAt),
            postSettings = oldCover, postSettingsVersion = first.updatedAt, studioAutosave = true
        ))
        assertEquals(HttpStatusCode.Conflict, blockedAutosave.status)
        val newEnglish = save(first, UpdateVariantRequest(
            "Latest", "shared-url", status = PostStatus.PUBLISHED,
            studioVersion = StudioVersion(live.updatedAt, restoredPrivate.studioDraft!!.revision),
            postSettings = newCover, postSettingsVersion = first.updatedAt
        )).body<PostVariantDto>()
        val thaiVersion = StudioVersion(thai.updatedAt)
        val stale = saveThai(UpdateVariantRequest(
            "ฉบับแปล", "thai-story", status = PostStatus.PUBLISHED, studioVersion = thaiVersion,
            postSettings = oldCover, postSettingsVersion = first.updatedAt
        ))
        assertEquals(HttpStatusCode.Conflict, stale.status)
        val scheduled = saveThai(UpdateVariantRequest(
            "ฉบับแปล", "thai-story", contentHtml = "<h2>หัวข้อหลัก</h2>", status = PostStatus.SCHEDULED,
            scheduledAt = firstSchedule, studioVersion = thaiVersion
        )).body<PostVariantDto>()
        assertEquals(PostStatus.SCHEDULED, scheduled.status)
        val newSchedule = Instant.now().plusSeconds(7200).toString()
        val rescheduled = saveThai(UpdateVariantRequest(
            "ฉบับแปล", "thai-story", status = PostStatus.SCHEDULED, scheduledAt = newSchedule,
            studioVersion = StudioVersion(scheduled.updatedAt)
        )).body<PostVariantDto>()
        assertEquals(Instant.parse(newSchedule).epochSecond, Instant.parse(rescheduled.scheduledAt).epochSecond)
        val privateTag = client.post("/api/console/blogs/${blog.id}/tags") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateTagRequest("Private tag", "private-tag"))
        }.body<TagDto>()
        val privateSettings = oldCover.copy(
            tagIds = listOf(privateTag.id),
            seriesSlug = "private-series",
            seriesTitle = "Private series",
            seriesOrder = 6
        )
        val privateWorkingCopy = StudioDraftContent(
            title = "Private Thai draft",
            slug = "private-thai-story",
            description = "Private SEO",
            contentJson = "{}",
            contentHtml = "<p>Private Thai draft</p>",
            postSettings = privateSettings,
            scheduledAt = rescheduled.scheduledAt,
            postSettingsVersion = newEnglish.postSettingsVersion
        )
        suspend fun savePrivateWorkingCopy(version: StudioVersion, content: StudioDraftContent) =
            client.put("$postsPath/${first.id}/variants/th/studio-draft") {
                bearerAuth(token)
                contentType(ContentType.Application.Json)
                setBody(StudioDraftRequest(version, content))
            }.body<StudioDraftDto>()
        val savedPrivateWorkingCopy = savePrivateWorkingCopy(StudioVersion(rescheduled.updatedAt), privateWorkingCopy)
        val liveBeforeCancellation = client.get(publicUrl).body<PublicPostDetailDto>()
        val reverted = saveThai(UpdateVariantRequest(
            privateWorkingCopy.title, privateWorkingCopy.slug,
            status = PostStatus.DRAFT,
            studioVersion = StudioVersion(rescheduled.updatedAt, savedPrivateWorkingCopy.revision)
        )).body<PostVariantDto>()
        assertEquals(PostStatus.DRAFT, reverted.status)
        assertNull(reverted.scheduledAt)
        assertEquals(privateSettings, reverted.studioDraft?.content?.postSettings)
        assertEquals(
            privateWorkingCopy.copy(scheduledAt = null, publishedAt = null),
            reverted.studioDraft?.content
        )
        val livePublic = client.get(publicUrl).body<PublicPostDetailDto>()
        assertEquals(liveBeforeCancellation.contentHtml, livePublic.contentHtml)
        assertEquals(newCover.featuredImageUrl, livePublic.featuredImageUrl)
        assertTrue(livePublic.tags.isEmpty())
        val liveReader = client.get("/shared-url") { header(HttpHeaders.Host, "studio-review.localhost") }.bodyAsText()
        assertTrue(liveReader.contains(newCover.featuredImageUrl!!))
        assertTrue(!liveReader.contains(oldCover.featuredImageUrl!!))
        assertTrue(!liveReader.contains("Private tag"))
        val finalPost = client.get("$postsPath/${first.id}") { bearerAuth(token) }.body<PostDto>()
        assertEquals(newCover.featuredImageUrl, finalPost.featuredImageUrl)
        assertEquals(newEnglish.postSettingsVersion, finalPost.updatedAt)
        assertEquals(
            privateWorkingCopy.copy(scheduledAt = null, publishedAt = null),
            finalPost.variants.single { it.languageCode == "th" }.studioDraft?.content
        )

        val scheduledAgain = saveThai(UpdateVariantRequest(
            rescheduled.title, rescheduled.slug, contentHtml = rescheduled.contentHtml,
            status = PostStatus.SCHEDULED, scheduledAt = newSchedule,
            studioVersion = StudioVersion(reverted.updatedAt, reverted.studioDraft!!.revision)
        )).body<PostVariantDto>()
        val privateBeforeDiscard = savePrivateWorkingCopy(
            StudioVersion(scheduledAgain.updatedAt, scheduledAgain.studioDraft?.revision),
            privateWorkingCopy.copy(scheduledAt = scheduledAgain.scheduledAt)
        )
        val clearedSettings = UpdatePostRequest(featuredImageUrl = "", tagIds = emptyList(), seriesSlug = "")
        val discarded = saveThai(UpdateVariantRequest(
            scheduledAgain.title, scheduledAgain.slug, description = "",
            contentJson = scheduledAgain.contentJson, contentHtml = scheduledAgain.contentHtml,
            status = PostStatus.DRAFT, postSettings = clearedSettings,
            studioVersion = StudioVersion(scheduledAgain.updatedAt, privateBeforeDiscard.revision)
        )).body<PostVariantDto>()
        val reopened = client.get("$postsPath/${first.id}") { bearerAuth(token) }.body<PostDto>()
        val reopenedThai = reopened.variants.single { it.languageCode == "th" }
        assertEquals(PostStatus.DRAFT, reopenedThai.status)
        assertNull(reopenedThai.scheduledAt)
        assertEquals(
            privateBeforeDiscard.content.copy(
                title = scheduledAgain.title, slug = scheduledAgain.slug, description = "",
                contentJson = scheduledAgain.contentJson, contentHtml = scheduledAgain.contentHtml,
                postSettings = privateSettings.copy(
                    featuredImageUrl = "", tagIds = emptyList(), seriesSlug = "", seriesTitle = null, seriesOrder = null
                ),
                scheduledAt = null, publishedAt = null
            ),
            reopenedThai.studioDraft?.content
        )
        val liveAfterDiscard = client.get(publicUrl).body<PublicPostDetailDto>()
        assertEquals(livePublic.contentHtml, liveAfterDiscard.contentHtml)
        assertEquals(livePublic.featuredImageUrl, liveAfterDiscard.featuredImageUrl)
        assertEquals(livePublic.tags, liveAfterDiscard.tags)
        assertEquals(finalPost.updatedAt, reopened.updatedAt)

        assertEquals(HttpStatusCode.OK, saveThai(UpdateVariantRequest(
            "ฉบับแปล", "thai-story", status = PostStatus.PUBLISHED,
            studioVersion = StudioVersion(discarded.updatedAt, discarded.studioDraft!!.revision)
        )).status)
        suspend fun reader(path: String) = client.get(path) { header(HttpHeaders.Host, "studio-review.localhost") }.bodyAsText()
        assertTrue(reader("/thai-story").contains("""<html lang="en">"""))
        assertTrue(reader("/").contains("""<html lang="en">"""))
        assertEquals(HttpStatusCode.OK, save(first, UpdateVariantRequest(
            "Latest", "shared-url", contentHtml = "<h2>English section</h2>", status = PostStatus.PUBLISHED,
            studioVersion = StudioVersion(newEnglish.updatedAt)
        )).status)
        assertEquals(HttpStatusCode.OK, client.put("/api/console/blogs/${blog.id}") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateBlogRequest(defaultLanguage = "th"))
        }.status)
        val englishReader = reader("/shared-url")
        assertTrue(englishReader.contains("""<html lang="th">"""))
        assertTrue(reader("/").contains("""<html lang="th">"""))
    }

    @Test
    fun studioAuthorCanSaveTheirOwnDraft(@TempDir tempDir: File) = testApplication {
        application { configureApp(createTestConfig(tempDir), initDb = false, startScheduler = false) }
        val client = createClient { install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) } }
        suspend fun register(name: String) = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("$name@example.test", "password123", name))
        }.body<AuthResponse>()
        val editor = register("studio-permissions-editor")
        val author = register("studio-permissions-author")
        val blog = client.post("/api/console/blogs") {
            bearerAuth(editor.token)
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest("studio-permissions", "Studio Permissions"))
        }.body<BlogDto>()
        transaction {
            BlogMembers.insert {
                it[blogId] = blog.id
                it[userId] = author.user.id
                it[role] = BlogRole.AUTHOR.name
            }
        }
        val postsPath = "/api/console/blogs/${blog.id}/posts"
        val created = client.post(postsPath) {
            bearerAuth(author.token)
            contentType(ContentType.Application.Json)
            setBody(CreatePostRequest("Author draft", "author-draft"))
        }.body<PostDto>()
        assertEquals(author.user.id, created.createdByUserId)
        assertEquals(BlogRole.AUTHOR, client.get("/api/console/blogs/${blog.id}") {
            bearerAuth(author.token)
        }.body<BlogDto>().memberRole)
        val authorTag = client.post("/api/console/blogs/${blog.id}/tags") {
            bearerAuth(author.token)
            contentType(ContentType.Application.Json)
            setBody(CreateTagRequest("Author tag", "author-tag"))
        }
        assertEquals(HttpStatusCode.Forbidden, authorTag.status)
        val variantPath = "$postsPath/${created.id}/variants/en"
        val initial = created.variants.single()
        val pending = StudioDraftContent("Own draft", "author-draft", "", "{}", "<p>Draft body</p>")
        val saved = client.put("$variantPath/studio-draft") {
            bearerAuth(author.token)
            contentType(ContentType.Application.Json)
            setBody(StudioDraftRequest(StudioVersion(initial.updatedAt), pending))
        }.body<StudioDraftDto>()
        assertEquals(pending, saved.content)
        val publish = client.put(variantPath) {
            bearerAuth(author.token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest("Author draft", "author-draft", status = PostStatus.PUBLISHED,
                studioVersion = StudioVersion(initial.updatedAt, saved.revision)))
        }
        assertEquals(HttpStatusCode.Forbidden, publish.status)
    }

    @Test
    fun scheduledTranslationKeepsSharedSettingsPrivateUntilPublication(@TempDir tempDir: File) = testApplication {
        application { configureApp(createTestConfig(tempDir), initDb = false, startScheduler = false) }
        val client = createClient { install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) } }
        val token = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("scheduled-settings@example.test", "password123", "Scheduled settings"))
        }.body<AuthResponse>().token
        val blog = client.post("/api/console/blogs") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest("scheduled-settings", "Scheduled settings"))
        }.body<BlogDto>()
        suspend fun createTag(slug: String) = client.post("/api/console/blogs/${blog.id}/tags") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateTagRequest(slug, slug))
        }.body<TagDto>()
        val oldTag = createTag("live-tag")
        val scheduledTag = createTag("scheduled-tag")
        val postsPath = "/api/console/blogs/${blog.id}/posts"
        val liveCover = "https://images.example.test/live.jpg"
        val scheduledCover = "https://images.example.test/scheduled.jpg"
        val post = client.post(postsPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreatePostRequest(
                title = "Live English story",
                slug = "live-english-story",
                status = PostStatus.PUBLISHED,
                featuredImageUrl = liveCover,
                tagIds = listOf(oldTag.id),
                seriesSlug = "live-series",
                seriesTitle = "Live series",
                seriesOrder = 1
            ))
        }.body<PostDto>()
        val thaiPath = "$postsPath/${post.id}/variants/th"
        val thai = client.post(thaiPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest("Thai story", "thai-story", status = PostStatus.DRAFT))
        }.body<PostVariantDto>()
        val scheduledAt = Instant.now().plusSeconds(3600).toString()
        val scheduledSettings = UpdatePostRequest(
            featuredImageUrl = scheduledCover,
            tagIds = listOf(scheduledTag.id),
            seriesSlug = "scheduled-series",
            seriesTitle = "Scheduled series",
            seriesOrder = 2
        )
        val scheduled = client.put(thaiPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest(
                "Thai story", "thai-story", status = PostStatus.SCHEDULED, scheduledAt = scheduledAt,
                studioVersion = StudioVersion(thai.updatedAt), postSettings = scheduledSettings,
                postSettingsVersion = post.updatedAt
            ))
        }.body<PostVariantDto>()
        assertEquals(scheduledSettings, scheduled.studioDraft?.content?.postSettings)
        assertEquals(
            ScheduledPostSettingsSnapshot(scheduledSettings, post.updatedAt),
            Json.decodeFromString(
                transaction {
                    PostVariants.selectAll().where { PostVariants.id eq scheduled.id }
                        .first()[PostVariants.scheduledPostSettings]!!
                }
            )
        )
        val changedWorkingSettings = scheduledSettings.copy(
            featuredImageUrl = liveCover,
            tagIds = listOf(oldTag.id),
            seriesSlug = "later-working-series",
            seriesTitle = "Later working series",
            seriesOrder = 3
        )
        val scheduledDraft = assertNotNull(scheduled.studioDraft)
        val autosavedDraft = client.put("$thaiPath/studio-draft") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(StudioDraftRequest(
                StudioVersion(scheduled.updatedAt, scheduledDraft.revision),
                scheduledDraft.content.copy(postSettings = changedWorkingSettings)
            ))
        }.also { assertEquals(HttpStatusCode.OK, it.status) }.body<StudioDraftDto>()
        assertEquals(changedWorkingSettings, autosavedDraft.content.postSettings)
        assertEquals(
            ScheduledPostSettingsSnapshot(scheduledSettings, post.updatedAt),
            Json.decodeFromString(
                transaction {
                    PostVariants.selectAll().where { PostVariants.id eq scheduled.id }
                        .first()[PostVariants.scheduledPostSettings]!!
                }
            )
        )
        val beforePublish = client.get("$postsPath/${post.id}") { bearerAuth(token) }.body<PostDto>()
        assertEquals(liveCover, beforePublish.featuredImageUrl)
        assertEquals(listOf(oldTag.id), beforePublish.tags.map { it.id })
        assertEquals("live-series", beforePublish.seriesSlug)

        transaction {
            PostVariants.update({ PostVariants.id eq scheduled.id }) {
                it[PostVariants.scheduledAt] = Instant.now().minusSeconds(1)
            }
        }
        val scheduler = SchedulerService(
            revisionService = RevisionService(),
            postService = PostService(revisionService = RevisionService())
        )
        assertEquals(1, scheduler.publishDuePosts(blog.id))

        val afterPublish = client.get("$postsPath/${post.id}") { bearerAuth(token) }.body<PostDto>()
        assertEquals(scheduledCover, afterPublish.featuredImageUrl)
        assertEquals(listOf(scheduledTag.id), afterPublish.tags.map { it.id })
        assertEquals("scheduled-series", afterPublish.seriesSlug)
        assertEquals("Scheduled series", afterPublish.seriesTitle)
        assertEquals(2, afterPublish.seriesOrder)
        val publishedThai = afterPublish.variants.single { it.languageCode == "th" }
        assertEquals(PostStatus.PUBLISHED, publishedThai.status)
        assertEquals(autosavedDraft, publishedThai.studioDraft)
        assertEquals(changedWorkingSettings, publishedThai.studioDraft?.content?.postSettings)
        assertNull(transaction {
            PostVariants.selectAll().where { PostVariants.id eq publishedThai.id }
                .first()[PostVariants.scheduledPostSettings]
        })
    }

    @Test
    fun legacyRevisionRestoreKeepsTheCurrentPublishedStatus(@TempDir tempDir: File) = testApplication {
        application { configureApp(createTestConfig(tempDir), initDb = false, startScheduler = false) }
        val client = createClient { install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) } }
        val token = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("legacy-restore@example.test", "password123", "Legacy restore"))
        }.body<AuthResponse>().token
        val blog = client.post("/api/console/blogs") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest("legacy-restore", "Legacy restore"))
        }.body<BlogDto>()
        val postsPath = "/api/console/blogs/${blog.id}/posts"
        val draft = client.post(postsPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreatePostRequest("Live story", "live-story"))
        }.body<PostDto>()
        val variantPath = "$postsPath/${draft.id}/variants/en"
        val savedDraft = client.put(variantPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest(
                "Earlier title", "live-story", subtitle = "Earlier display subtitle",
                contentHtml = "<p>Earlier copy</p>", status = PostStatus.DRAFT
            ))
        }.body<PostVariantDto>()
        val historyPath = "$variantPath/revisions"
        val olderRevision = client.get(historyPath) { bearerAuth(token) }
            .body<List<PostRevisionDto>>().first { it.status == PostStatus.DRAFT }
        client.put(variantPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest(
                "Live title", "live-story", subtitle = "Live display subtitle",
                contentHtml = "<p>Live copy</p>", status = PostStatus.PUBLISHED,
                studioVersion = StudioVersion(savedDraft.updatedAt)
            ))
        }.also { assertEquals(HttpStatusCode.OK, it.status) }

        val restored = client.post("$historyPath/${olderRevision.id}/restore") {
            bearerAuth(token)
        }.body<PostVariantDto>()

        assertEquals(PostStatus.PUBLISHED, restored.status)
        assertEquals("Earlier display subtitle", restored.subtitle)
        assertEquals("<p>Earlier copy</p>", restored.contentHtml)
        assertEquals(
            "<p>Earlier copy</p>",
            client.get("/api/public/posts/live-story?subdomain=${blog.subdomain}")
                .body<PublicPostDetailDto>().contentHtml
        )

        val clearedRevisionVariant = client.put(variantPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest(
                "Live title", "live-story", subtitle = "", contentHtml = "<p>Live copy</p>",
                status = PostStatus.PUBLISHED, studioVersion = StudioVersion(restored.updatedAt)
            ))
        }.body<PostVariantDto>()
        assertNull(clearedRevisionVariant.subtitle)
        val nullSubtitleRevision = client.get(historyPath) { bearerAuth(token) }
            .body<List<PostRevisionDto>>()
            .first { it.title == "Live title" && it.subtitle == null }
        client.put(variantPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest(
                "Live title", "live-story", subtitle = "Current display subtitle",
                contentHtml = "<p>Live copy</p>", status = PostStatus.PUBLISHED,
                studioVersion = StudioVersion(clearedRevisionVariant.updatedAt)
            ))
        }.also { assertEquals(HttpStatusCode.OK, it.status) }
        val clearedByRestore = client.post("$historyPath/${nullSubtitleRevision.id}/restore") {
            bearerAuth(token)
        }.body<PostVariantDto>()
        assertEquals(PostStatus.PUBLISHED, clearedByRestore.status)
        assertNull(clearedByRestore.subtitle)
    }

    @Test
    fun legacyRevisionRestorePreservesReviewedScheduledSettings(@TempDir tempDir: File) = testApplication {
        application { configureApp(createTestConfig(tempDir), initDb = false, startScheduler = false) }
        val client = createClient { install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) } }
        val token = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("scheduled-restore@example.test", "password123", "Scheduled restore"))
        }.body<AuthResponse>().token
        val blog = client.post("/api/console/blogs") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest("scheduled-restore", "Scheduled restore"))
        }.body<BlogDto>()
        val postsPath = "/api/console/blogs/${blog.id}/posts"
        val post = client.post(postsPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreatePostRequest(
                "Live English story", "live-english-story", status = PostStatus.PUBLISHED
            ))
        }.body<PostDto>()
        val thaiPath = "$postsPath/${post.id}/variants/th"
        val thaiDraft = client.post(thaiPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest(
                "Thai story", "thai-story", contentHtml = "<p>Thai draft</p>", status = PostStatus.DRAFT
            ))
        }.body<PostVariantDto>()
        val oldRevision = client.get("$thaiPath/revisions") { bearerAuth(token) }
            .body<List<PostRevisionDto>>().first { it.status == PostStatus.DRAFT }
        val currentPost = client.get("$postsPath/${post.id}") { bearerAuth(token) }.body<PostDto>()
        val scheduledSettings = UpdatePostRequest(featuredImageUrl = "https://images.example.test/reviewed.jpg")
        val scheduledAt = Instant.now().plusSeconds(3600).toString()
        val scheduled = client.put(thaiPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest(
                "Thai story", "thai-story", contentHtml = "<p>Scheduled copy</p>",
                status = PostStatus.SCHEDULED, scheduledAt = scheduledAt,
                studioVersion = StudioVersion(thaiDraft.updatedAt),
                postSettings = scheduledSettings, postSettingsVersion = currentPost.updatedAt
            ))
        }.body<PostVariantDto>()
        assertEquals(PostStatus.SCHEDULED, scheduled.status)
        assertSameScheduledInstant(scheduledAt, scheduled.scheduledAt)
        val scheduledDraft = assertNotNull(scheduled.studioDraft)
        val changedWorkingSettings = scheduledSettings.copy(
            featuredImageUrl = "https://images.example.test/unreviewed.jpg"
        )
        val savedWorkingDraft = client.put("$thaiPath/studio-draft") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(StudioDraftRequest(
                StudioVersion(scheduled.updatedAt, scheduledDraft.revision),
                scheduledDraft.content.copy(postSettings = changedWorkingSettings)
            ))
        }.also { assertEquals(HttpStatusCode.OK, it.status) }.body<StudioDraftDto>()
        assertEquals(changedWorkingSettings, savedWorkingDraft.content.postSettings)

        val reviewedSnapshotBefore = transaction {
            PostVariants.selectAll().where { PostVariants.id eq scheduled.id }
                .first()[PostVariants.scheduledPostSettings]!!
        }
        val restored = client.post("$thaiPath/revisions/${oldRevision.id}/restore") {
            bearerAuth(token)
        }.also { assertEquals(HttpStatusCode.OK, it.status) }.body<PostVariantDto>()
        val reviewedSnapshotAfter = transaction {
            PostVariants.selectAll().where { PostVariants.id eq scheduled.id }
                .first()[PostVariants.scheduledPostSettings]!!
        }

        assertEquals(PostStatus.SCHEDULED, restored.status)
        assertSameScheduledInstant(scheduledAt, restored.scheduledAt)
        assertEquals(changedWorkingSettings, restored.studioDraft?.content?.postSettings)
        assertEquals(reviewedSnapshotBefore, reviewedSnapshotAfter)
        assertEquals(
            ScheduledPostSettingsSnapshot(scheduledSettings, currentPost.updatedAt),
            Json.decodeFromString(reviewedSnapshotAfter)
        )
    }

    @Test
    fun studioWritesValidateTagsSlugsLanguageCreationAndRestoreContracts(@TempDir tempDir: File) = testApplication {
        application { configureApp(createTestConfig(tempDir), initDb = false, startScheduler = false) }
        val client = createClient { install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) } }
        val token = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("studio-contracts@example.test", "password123", "Studio Contracts"))
        }.body<AuthResponse>().token

        suspend fun createBlog(name: String) = client.post("/api/console/blogs") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest(name, name))
        }.body<BlogDto>()

        val blog = createBlog("studio-contracts")
        val otherBlog = createBlog("studio-contracts-other")
        val postsPath = "/api/console/blogs/${blog.id}/posts"
        val otherTagsPath = "/api/console/blogs/${otherBlog.id}/tags"
        val foreignTag = client.post(otherTagsPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateTagRequest("Foreign", "foreign"))
        }.body<TagDto>()

        val crossTenantCreate = client.post(postsPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreatePostRequest("Invalid tag", "invalid-tag", tagIds = listOf(foreignTag.id)))
        }
        assertEquals(HttpStatusCode.BadRequest, crossTenantCreate.status)
        assertTrue(client.get(postsPath) { bearerAuth(token) }.body<List<PostListItemDto>>().isEmpty())

        suspend fun create(request: CreatePostRequest) = client.post(postsPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(request)
        }

        val directReserved = create(CreatePostRequest("Reserved create", "search", status = PostStatus.PUBLISHED))
        assertEquals(HttpStatusCode.BadRequest, directReserved.status)
        val directBadSlug = create(CreatePostRequest("Invalid create", "bad/path", status = PostStatus.PUBLISHED))
        assertEquals(HttpStatusCode.BadRequest, directBadSlug.status)
        val scheduledReserved = create(CreatePostRequest("Reserved schedule", "search", status = PostStatus.SCHEDULED))
        assertEquals(HttpStatusCode.BadRequest, scheduledReserved.status)

        val first = create(CreatePostRequest("First story", "shared-direct")).body<PostDto>()
        val second = create(CreatePostRequest("Second story", "second-direct")).body<PostDto>()
        val publishFirst = client.put("$postsPath/${first.id}/variants/en") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest("First story", "shared-direct", status = PostStatus.PUBLISHED))
        }
        assertEquals(HttpStatusCode.OK, publishFirst.status)
        val duplicateDirectCreate = create(CreatePostRequest("Duplicate direct", "shared-direct", status = PostStatus.PUBLISHED))
        assertEquals(HttpStatusCode.BadRequest, duplicateDirectCreate.status)

        val otherLive = create(CreatePostRequest("Other live story", "other-live", status = PostStatus.PUBLISHED))
        assertEquals(HttpStatusCode.Created, otherLive.status)

        val duplicateBulkPublish = client.put("$postsPath/${second.id}/variants/en") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest("Second story", "shared-direct", status = PostStatus.PUBLISHED))
        }
        assertEquals(HttpStatusCode.BadRequest, duplicateBulkPublish.status)

        val reservedBulkPublish = client.put("$postsPath/${second.id}/variants/en") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest("Second story", "search", status = PostStatus.PUBLISHED))
        }
        assertEquals(HttpStatusCode.BadRequest, reservedBulkPublish.status)

        val retainedPublicReservedSlug = client.put("$postsPath/${first.id}/variants/en") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest("First story", "search"))
        }
        assertEquals(HttpStatusCode.BadRequest, retainedPublicReservedSlug.status)
        val retainedPublicTakenSlug = client.put("$postsPath/${first.id}/variants/en") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest("First story", "other-live"))
        }
        assertEquals(HttpStatusCode.BadRequest, retainedPublicTakenSlug.status)

        val addLanguagePath = "$postsPath/${second.id}/variants/th"
        val addLanguage = client.post(addLanguagePath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest("ฉบับแปล", "second-th", status = PostStatus.DRAFT))
        }
        assertEquals(HttpStatusCode.Created, addLanguage.status)
        val duplicateLanguage = client.post(addLanguagePath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest("Overwrite attempt", "overwritten", status = PostStatus.DRAFT))
        }
        assertEquals(HttpStatusCode.Conflict, duplicateLanguage.status)
        assertEquals("ฉบับแปล", client.get("$postsPath/${second.id}") {
            bearerAuth(token)
        }.body<PostDto>().variants.single { it.languageCode == "th" }.title)

        val replayKey = java.util.UUID.randomUUID().toString()
        val idempotentRequest = CreatePostRequest("Account draft", "account-draft", studioDraftKey = replayKey)
        val accountDraft = create(idempotentRequest).body<PostDto>()
        val initial = accountDraft.variants.single()
        val privateContent = StudioDraftContent(
            "Private replay copy", "private-replay", "", "{}", "<p>Private replay copy</p>"
        )
        client.put("$postsPath/${accountDraft.id}/variants/en/studio-draft") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(StudioDraftRequest(StudioVersion(initial.updatedAt), privateContent))
        }
        val replay = create(idempotentRequest).body<PostDto>()
        assertEquals(privateContent, replay.variants.single().studioDraft?.content)
        val otherUserToken = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("studio-replay-other@example.test", "password123", "Other writer"))
        }.body<AuthResponse>().token
        val crossUserReplay = client.post(postsPath) {
            bearerAuth(otherUserToken)
            contentType(ContentType.Application.Json)
            setBody(idempotentRequest)
        }
        assertEquals(HttpStatusCode.Forbidden, crossUserReplay.status)

        val historyPath = "$postsPath/${first.id}/variants/en/revisions"
        val priorRevision = client.get(historyPath) { bearerAuth(token) }.body<List<PostRevisionDto>>()
            .first { it.title == "First story" }
        val legacyRestore = client.post("$historyPath/${priorRevision.id}/restore") {
            bearerAuth(token)
        }
        assertEquals(HttpStatusCode.OK, legacyRestore.status)
        assertEquals("First story", legacyRestore.body<PostVariantDto>().title)

        val foreignPost = client.post("/api/console/blogs/${otherBlog.id}/posts") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreatePostRequest("Foreign snapshot", "foreign-snapshot"))
        }.body<PostDto>()
        val foreignVariant = foreignPost.variants.single()
        client.put("/api/console/blogs/${otherBlog.id}/posts/${foreignPost.id}/variants/en") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateVariantRequest(
                "Foreign snapshot revision", "foreign-snapshot", contentHtml = "<p>Other tenant</p>",
                status = PostStatus.DRAFT, studioVersion = StudioVersion(foreignVariant.updatedAt)
            ))
        }
        val foreignRevision = client.get(
            "/api/console/blogs/${otherBlog.id}/posts/${foreignPost.id}/variants/en/revisions"
        ) { bearerAuth(token) }.body<List<PostRevisionDto>>().first()
        val restoredFirst = legacyRestore.body<PostVariantDto>()
        val studioRestoreAcrossTenants = client.post("$historyPath/${foreignRevision.id}/studio-restore") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(StudioVersion(restoredFirst.updatedAt))
        }
        assertEquals(HttpStatusCode.NotFound, studioRestoreAcrossTenants.status)
        val legacyRestoreAcrossTenants = client.post("$historyPath/${foreignRevision.id}/restore") {
            bearerAuth(token)
        }
        assertEquals(HttpStatusCode.NotFound, legacyRestoreAcrossTenants.status)

        transaction {
            PostTags.insert {
                it[PostTags.postId] = first.id
                it[PostTags.tagId] = foreignTag.id
            }
        }
        assertTrue(client.get("$postsPath/${first.id}") {
            bearerAuth(token)
        }.body<PostDto>().tags.isEmpty())
        assertTrue(PostService().listPosts(blog.id).single { it.id == first.id }.tags.isEmpty())
        assertTrue(PostService().searchPublishedPosts(blog.id, "First").single().tags.isEmpty())
        assertTrue(PostService().listPublicPosts(blog.id).single { it.id == first.id }.tags.isEmpty())

        val beforeFailedSnapshot = client.get("$postsPath/${second.id}") {
            bearerAuth(token)
        }.body<PostDto>().variants.single { it.languageCode == "th" }
        val failedWrite = runCatching {
            PostService(revisionService = RevisionService()).saveVariant(
                second.id, blog.id, "th",
                UpdateVariantRequest("Must roll back", "must-roll-back", contentHtml = "<p>Must roll back</p>"),
                userId = Long.MAX_VALUE
            )
        }
        assertTrue(failedWrite.isFailure)
        val afterFailedSnapshot = client.get("$postsPath/${second.id}") {
            bearerAuth(token)
        }.body<PostDto>().variants.single { it.languageCode == "th" }
        assertEquals(beforeFailedSnapshot, afterFailedSnapshot)
    }

    @Test
    fun studioAiPreviewsTagsAndPrivateWritingProfiles(@TempDir tempDir: File) = testApplication {
        val reply = AtomicReference("")
        val pilotBlogIds = mutableSetOf<Long>()
        val provider = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        provider.createContext("/v1/chat/completions") { exchange ->
            exchange.requestBody.use { it.readBytes() }
            val content = Json.encodeToString(reply.get())
            val bytes = """{"choices":[{"message":{"content":$content}}],"usage":{"total_tokens":42}}""".toByteArray()
            exchange.sendResponseHeaders(200, bytes.size.toLong())
            exchange.responseBody.use { it.write(bytes) }
        }
        provider.start()
        try {
            application {
                configureApp(createTestConfig(tempDir).copy(
                    aiApiKey = "fixture-key",
                    aiBaseUrl = "http://127.0.0.1:${provider.address.port}/v1",
                    aiModel = "fixture-model",
                    aiEditorialEnabled = true,
                    aiEditorialBlogIds = pilotBlogIds,
                    aiWritingStyleEnabled = true
                ), initDb = false, startScheduler = false)
            }
            val client = createClient { install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) } }
            val token = client.post("/api/auth/register") {
                contentType(ContentType.Application.Json)
                setBody(RegisterRequest("studio-ai@test.example", "password123", "Studio AI tester"))
            }.body<AuthResponse>().token
            suspend fun blog(name: String) = client.post("/api/console/blogs") {
                bearerAuth(token)
                contentType(ContentType.Application.Json)
                setBody(CreateBlogRequest(subdomain = name, title = name))
            }.body<BlogDto>()
            val blog = blog("studio-ai")
            pilotBlogIds += blog.id
            val otherBlog = blog("studio-ai-other")
            val base = "/api/console/blogs/${blog.id}"
            val allowedAiStatus = client.get("$base/ai/status") {
                bearerAuth(token)
            }.body<AiStatusDto>()
            val otherAiStatus = client.get("/api/console/blogs/${otherBlog.id}/ai/status") {
                bearerAuth(token)
            }.body<AiStatusDto>()
            assertTrue(allowedAiStatus.editorialEnabled)
            assertTrue(allowedAiStatus.writingStyleEnabled)
            assertFalse(otherAiStatus.editorialEnabled)
            assertFalse(otherAiStatus.writingStyleEnabled)
            suspend fun create(
                title: String,
                lang: String,
                html: String,
                status: PostStatus = PostStatus.DRAFT,
                subtitle: String? = null
            ) =
                client.post("$base/posts") {
                    bearerAuth(token)
                    contentType(ContentType.Application.Json)
                    setBody(CreatePostRequest(
                        title, title.lowercase().replace(' ', '-'), lang, contentHtml = html, status = status,
                        subtitle = subtitle
                    ))
                }.body<PostDto>()
            suspend fun getPost(id: Long) = client.get("$base/posts/$id") { bearerAuth(token) }.body<PostDto>()

            val english = create(
                "English story", "en", """<h2>Start here</h2><p><a href="/guide">A practical guide</a></p>""",
                subtitle = "An English display subtitle"
            )
            val thai = create("Thai story", "th", """<h2>เริ่มต้น</h2><p><a href="/guide">คู่มือปฏิบัติ</a></p>""")
            suspend fun preview(post: PostDto, from: String, to: String) = client.post("$base/posts/${post.id}/ai/translate") {
                bearerAuth(token)
                contentType(ContentType.Application.Json)
                setBody(TranslatePostAiRequest(from, to))
            }
            suspend fun apply(post: PostDto, preview: TranslationPreviewDto) =
                client.post("$base/posts/${post.id}/ai/translate/apply") {
                    bearerAuth(token)
                    contentType(ContentType.Application.Json)
                    setBody(preview)
                }

            reply.set("""{"title":"Missing markup"}""")
            assertEquals(HttpStatusCode.BadGateway, preview(english, "en", "th").status)
            assertEquals(1, getPost(english.id).variants.size)
            reply.set(Json.encodeToString(AiTranslationResult(
                "คู่มือ", "thai-draft", contentHtml = thai.variants.single().contentHtml, subtitle = "คำบรรยาย"
            )))
            val englishPreview = preview(english, "en", "th").body<TranslationPreviewDto>()
            assertEquals("คำบรรยาย", englishPreview.subtitle)
            assertEquals(1, getPost(english.id).variants.size)
            val reviewedHtml = englishPreview.contentHtml.replace("เริ่มต้น", "เริ่มอ่านที่นี่")
            val reviewedJson = """{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Reviewed translation"}]}]}"""
            val applied = apply(
                english,
                englishPreview.copy(title = "คู่มือฉบับร่าง", contentHtml = reviewedHtml, contentJson = reviewedJson)
            ).body<PostVariantDto>()
            assertEquals(PostStatus.DRAFT, applied.status)
            assertEquals("คู่มือฉบับร่าง", applied.title)
            assertEquals("คำบรรยาย", applied.subtitle)
            assertEquals(reviewedJson, applied.contentJson)
            assertEquals(reviewedHtml, getPost(english.id).variants.single { it.languageCode == "th" }.contentHtml)
            assertEquals(HttpStatusCode.Conflict, apply(english, englishPreview).status)

            reply.set(Json.encodeToString(AiTranslationResult("Guide", "english-draft", contentHtml = english.variants.single().contentHtml)))
            val thaiPreview = preview(thai, "th", "en").body<TranslationPreviewDto>()
            val source = thai.variants.single()
            val changed = client.put("$base/posts/${thai.id}/variants/th/studio-draft") {
                bearerAuth(token)
                contentType(ContentType.Application.Json)
                setBody(StudioDraftRequest(StudioVersion(source.updatedAt), StudioDraftContent(
                    source.title, source.slug, "", "{}", """<h2>เริ่มต้น</h2><p><a href="/guide">คู่มือฉบับปรับปรุง</a></p>"""
                )))
            }
            assertEquals(HttpStatusCode.OK, changed.status)
            assertEquals(HttpStatusCode.Conflict, apply(thai, thaiPreview).status)
            assertEquals(1, getPost(thai.id).variants.size)
            val refreshedPreview = preview(thai, "th", "en").body<TranslationPreviewDto>()
            assertEquals(
                "en",
                apply(thai, refreshedPreview.copy(contentJson = """{"type":"doc","content":[]}"""))
                    .body<PostVariantDto>().languageCode
            )

            val subtitleSource = create(
                "Private subtitle source",
                "en",
                """<h2>Source heading</h2><p>Source body.</p>""",
                status = PostStatus.PUBLISHED,
                subtitle = "Published subtitle"
            )
            val subtitleSourceVariant = subtitleSource.variants.single()
            val blankSubtitleDraft = client.put(
                "$base/posts/${subtitleSource.id}/variants/en/studio-draft"
            ) {
                bearerAuth(token)
                contentType(ContentType.Application.Json)
                setBody(StudioDraftRequest(
                    StudioVersion(subtitleSourceVariant.updatedAt),
                    StudioDraftContent(
                        title = subtitleSourceVariant.title,
                        slug = subtitleSourceVariant.slug,
                        description = subtitleSourceVariant.description.orEmpty(),
                        contentJson = subtitleSourceVariant.contentJson,
                        contentHtml = subtitleSourceVariant.contentHtml,
                        subtitle = null
                    )
                ))
            }
            assertEquals(HttpStatusCode.OK, blankSubtitleDraft.status)
            reply.set(Json.encodeToString(AiTranslationResult(
                "บทความที่แปลแล้ว",
                "private-subtitle-source-th",
                contentHtml = subtitleSourceVariant.contentHtml,
                subtitle = "Translated from the published subtitle"
            )))
            val blankSubtitlePreviewResponse = preview(subtitleSource, "en", "th")
            assertEquals(HttpStatusCode.OK, blankSubtitlePreviewResponse.status)
            assertNull(blankSubtitlePreviewResponse.body<TranslationPreviewDto>().subtitle)

            val tag = client.post("$base/tags") {
                bearerAuth(token)
                contentType(ContentType.Application.Json)
                setBody(CreateTagRequest("Kotlin", "kotlin"))
            }
            val tagId = tag.body<TagDto>().id
            reply.set("""{"tagIds":[$tagId,$tagId,999999],"newTags":["kotlin","Drafting"]}""")
            val suggested = client.post("$base/posts/${english.id}/ai/tags") {
                bearerAuth(token)
                contentType(ContentType.Application.Json)
                setBody(GenerateSeoAiRequest("en"))
            }.body<AiTagsResult>()
            assertEquals(AiTagsResult(listOf(tagId), listOf("Drafting")), suggested)
            assertTrue(getPost(english.id).tags.isEmpty())

            val first = create("Published guide", "en", "<p>Start with a practical example.</p>", PostStatus.PUBLISHED)
            val second = create("Published followup", "en", "<p>Explain the cost with a worked example.</p>", PostStatus.PUBLISHED)
            val stylePath = "$base/ai/writing-style/en"
            reply.set(
                """{"observations":[{"text":"Opens with an example","postId":${first.id},"quote":"Start with a practical example."},""" +
                    """{"text":"Unsupported","postId":${second.id},"quote":"This sentence is invented"}]}"""
            )
            val profile = client.post("$stylePath/generate") {
                bearerAuth(token)
                contentType(ContentType.Application.Json)
                setBody(WritingSourcesRequest(listOf(first.id, second.id)))
            }.body<WritingProfile>()
            assertEquals(1, profile.observations.size)
            assertNull(client.get(stylePath) { bearerAuth(token) }.body<WritingProfileState>().profile)
            assertEquals(HttpStatusCode.NoContent, client.put(stylePath) {
                bearerAuth(token)
                contentType(ContentType.Application.Json)
                setBody(profile.copy(preferences = "Keep technical identifiers."))
            }.status)
            assertEquals("Keep technical identifiers.", client.get(stylePath) {
                bearerAuth(token)
            }.body<WritingProfileState>().profile?.preferences)
            val collaborator = client.post("/api/auth/register") {
                contentType(ContentType.Application.Json)
                setBody(RegisterRequest("studio-ai-collaborator@test.example", "password123", "Collaborator"))
            }.body<AuthResponse>()
            transaction {
                BlogMembers.insert {
                    it[blogId] = blog.id
                    it[userId] = collaborator.user.id
                    it[role] = BlogRole.EDITOR.name
                }
            }
            assertNull(client.get(stylePath) { bearerAuth(collaborator.token) }.body<WritingProfileState>().profile)
            for (path in listOf("$base/ai/writing-style/th", "/api/console/blogs/${otherBlog.id}/ai/writing-style/en")) {
                assertNull(client.get(path) { bearerAuth(token) }.body<WritingProfileState>().profile)
            }
            reply.set("""{"strengths":["Concrete"],"suggestions":[{"quote":"A practical guide","advice":"Show one example","reason":"Clarity: show the result"}]}""")
            val review = client.post("$stylePath/review") {
                bearerAuth(token)
                contentType(ContentType.Application.Json)
                setBody(WritingFeedbackRequest("Current draft", english.variants.single().contentHtml))
            }.body<WritingFeedback>()
            assertEquals("A practical guide", review.suggestions.single().quote)
            assertTrue(review.usedStyleExamples)
            assertEquals(HttpStatusCode.NoContent, client.put(stylePath) {
                bearerAuth(token)
                contentType(ContentType.Application.Json)
                setBody(profile.copy(sourceIds = listOf(first.id), preferences = "Keep technical identifiers."))
            }.status)
            val generalReview = client.post("$stylePath/review") {
                bearerAuth(token)
                contentType(ContentType.Application.Json)
                setBody(WritingFeedbackRequest("Current draft", english.variants.single().contentHtml))
            }.body<WritingFeedback>()
            assertEquals(false, generalReview.usedStyleExamples)
            assertEquals(HttpStatusCode.NoContent, client.delete(stylePath) { bearerAuth(token) }.status)
            assertNull(client.get(stylePath) { bearerAuth(token) }.body<WritingProfileState>().profile)
        } finally {
            provider.stop(0)
        }
    }

    @Test
    fun studioDraftsStayPrivateUntilTheirVersionIsPublished(@TempDir tempDir: File) = testApplication {
        application { configureApp(createTestConfig(tempDir), initDb = false, startScheduler = false) }
        val client = createClient {
            install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) }
        }
        val token = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("studio-test@example.test", "password123", "Studio Author"))
        }.body<AuthResponse>().token
        val blog = client.post("/api/console/blogs") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateBlogRequest("studio-drafts", "Studio Drafts"))
        }.body<BlogDto>()
        val postsUrl = "/api/console/blogs/${blog.id}/posts"
        val newDraft = CreatePostRequest(
            title = "เรื่องใหม่", slug = "", languageCode = "th", contentHtml = "<p>ฉบับแรก</p>",
            studioDraftKey = "b81aadf4-48fb-43ee-aa69-59d070cff503"
        )
        suspend fun createDraft() = client.post(postsUrl) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(newDraft)
        }.body<PostDto>()
        val post = createDraft()
        assertEquals(post.id, createDraft().id)
        val initial = post.variants.single()
        assertEquals(PostStatus.DRAFT, initial.status)
        val variantUrl = "$postsUrl/${post.id}/variants/th"
        suspend fun update(body: UpdateVariantRequest) = client.put(variantUrl) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(body)
        }
        val published = update(UpdateVariantRequest(
            title = initial.title, slug = "first-story", contentHtml = initial.contentHtml,
            status = PostStatus.PUBLISHED, studioVersion = StudioVersion(initial.updatedAt)
        )).body<PostVariantDto>()
        val privateEdit = StudioDraftContent(
            title = "ชื่อที่แก้ไข", slug = published.slug, description = "", contentJson = "{}",
            contentHtml = "<p>ร่างส่วนตัว</p>", postSettings = UpdatePostRequest(isFeatured = true)
        )
        val saveRequest = StudioDraftRequest(StudioVersion(published.updatedAt), privateEdit)
        suspend fun saveDraft() = client.put("$variantUrl/studio-draft") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(saveRequest)
        }
        val savedDraft = saveDraft().body<StudioDraftDto>()
        assertEquals(savedDraft.revision, saveDraft().body<StudioDraftDto>().revision)

        val privatePost = client.get("$postsUrl/${post.id}") { bearerAuth(token) }.body<PostDto>()
        assertEquals(privateEdit.contentHtml, privatePost.variants.single().studioDraft?.content?.contentHtml)
        val publicUrl = "/api/public/posts/first-story?subdomain=studio-drafts"
        val live = client.get(publicUrl).body<PublicPostDetailDto>()
        assertEquals(initial.contentHtml, live.contentHtml)
        assertEquals(false, live.isFeatured)
        assertEquals(HttpStatusCode.Conflict, update(UpdateVariantRequest(
            title = "Stale", slug = published.slug, contentHtml = "<p>Stale browser</p>", status = PostStatus.PUBLISHED,
            studioVersion = StudioVersion(published.updatedAt)
        )).status)
        assertEquals(initial.contentHtml, client.get(publicUrl).body<PublicPostDetailDto>().contentHtml)

        val applied = update(UpdateVariantRequest(
            title = privateEdit.title, slug = privateEdit.slug, contentHtml = privateEdit.contentHtml,
            postSettings = privateEdit.postSettings, status = PostStatus.PUBLISHED,
            studioVersion = StudioVersion(published.updatedAt, savedDraft.revision)
        ))
        assertEquals(HttpStatusCode.OK, applied.status)
        val updated = client.get(publicUrl).body<PublicPostDetailDto>()
        assertEquals(privateEdit.contentHtml, updated.contentHtml)
        assertEquals(true, updated.isFeatured)
        assertEquals(HttpStatusCode.Conflict, saveDraft().status)
        assertNull(client.get("$postsUrl/${post.id}") { bearerAuth(token) }.body<PostDto>().variants.single().studioDraft)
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
                scheduledAt = if (status == PostStatus.SCHEDULED) Instant.now().plusSeconds(3600).toString() else null,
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
        val otherTag = client.post("/api/console/blogs/${otherBlog.id}/tags") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(CreateTagRequest(name = "Other tenant", slug = "other-tenant"))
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
            setBody(UpdateVariantRequest(title = title, slug = "auto", subtitle = "A separate display subtitle", description = manual))
        }.body<PostVariantDto>()
        val variantDetail = client.get(publicDetail).body<PublicPostDetailDto>()
        assertEquals(variant.updatedAt, variantDetail.modifiedAt)
        assertEquals(manual, variantDetail.description)
        assertEquals("A separate display subtitle", variant.subtitle)
        assertFalse("subtitle" in Json.parseToJsonElement(client.get(publicDetail).bodyAsText()).jsonObject)
        assertEquals(published, variantDetail.publishedAt)
        val publicPostHtml = client.get("/auto") {
            header(HttpHeaders.Host, "${blog.subdomain}.localhost")
        }.bodyAsText()
        assertFalse(publicPostHtml.contains("A separate display subtitle"))
        val revisions = client.get("$consolePosts/${auto.id}/variants/en/revisions") {
            bearerAuth(token)
        }.body<List<PostRevisionDto>>()
        assertEquals("A separate display subtitle", revisions.first().subtitle)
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

        val renderPreviewPath = "$consolePosts/render-preview"
        val renderPreviewRequest = PostRenderPreviewRequest(
            postId = auto.id,
            title = "Unpublished title",
            slug = "unpublished-preview",
            subtitle = "Preview subtitle",
            description = "Private draft description",
            contentHtml = "<h2>Preview heading</h2><p>Unpublished body</p>",
            languageCode = "en",
            featuredImageUrl = "https://images.example.test/preview.jpg",
            canonicalUrl = "https://canonical.example.test/story",
            publishedAt = published,
            tagIds = listOf(sharedTag.id, otherTag.id, sharedTag.id)
        )
        val privateHeadScript = "<script>window.previewHeadLeak = true</script>"
        val privateFootScript = "<script>window.previewFootLeak = true</script>"
        val blogWithScripts = client.put("/api/console/blogs/${blog.id}") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(UpdateBlogRequest(codeHead = privateHeadScript, codeFoot = privateFootScript))
        }.also { assertEquals(HttpStatusCode.OK, it.status) }.body<BlogDto>()
        assertEquals(privateHeadScript, blogWithScripts.codeHead)
        assertEquals(privateFootScript, blogWithScripts.codeFoot)
        val outsiderToken = client.post("/api/auth/register") {
            contentType(ContentType.Application.Json)
            setBody(RegisterRequest("preview-outsider@test.example", "password123", "Preview outsider"))
        }.body<AuthResponse>().token
        assertEquals(HttpStatusCode.Unauthorized, client.post(renderPreviewPath).status)
        assertEquals(HttpStatusCode.Forbidden, client.post(renderPreviewPath) {
            bearerAuth(outsiderToken)
            contentType(ContentType.Application.Json)
            setBody(renderPreviewRequest)
        }.status)
        val renderedPreview = client.post(renderPreviewPath) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(renderPreviewRequest)
        }.body<PostRenderPreviewDto>().html
        assertTrue(renderedPreview.contains("<title>Unpublished title - ${blog.title}</title>"))
        assertTrue(renderedPreview.contains("<p class=\"post-subtitle\">Preview subtitle</p>"))
        assertTrue(renderedPreview.contains("class=\"single-post\""))
        assertTrue(renderedPreview.contains("<link rel=\"stylesheet\" href=\"/assets/style.css\">"))
        assertTrue(renderedPreview.contains("Unpublished body"))
        assertTrue(renderedPreview.contains("href=\"/tag/${sharedTag.slug}\""))
        assertFalse(renderedPreview.contains("href=\"/tag/${otherTag.slug}\""))
        assertFalse(renderedPreview.contains("<form id=\"comment-submission-form\""))
        assertFalse(renderedPreview.contains("previewHeadLeak"))
        assertFalse(renderedPreview.contains("previewFootLeak"))

        val publicHtml = client.get("/auto") {
            header(HttpHeaders.Host, "${blog.subdomain}.localhost")
        }.bodyAsText()
        assertTrue(publicHtml.contains(privateHeadScript))
        assertTrue(publicHtml.contains(privateFootScript))
        assertTrue(publicHtml.contains("<form id=\"comment-submission-form\""))
        assertNull(client.get("$consolePosts/${noProse.id}") { bearerAuth(token) }.body<PostDto>().variants.single().description)
        assertEquals(manual, client.get(publicDetail).body<PublicPostDetailDto>().description)
    }

    // TIMESTAMP columns keep microsecond precision, so Instant.now() nanoseconds
    // can round on write. Compare parsed instants within 1 microsecond.
    private fun assertSameScheduledInstant(expected: String, actual: String?) {
        val expectedInstant = Instant.parse(expected)
        val actualInstant = Instant.parse(assertNotNull(actual))
        val deltaNanos = kotlin.math.abs(Duration.between(expectedInstant, actualInstant).toNanos())
        assertTrue(
            deltaNanos <= 1_000,
            "scheduledAt drifted by ${deltaNanos}ns: expected $expected but was $actual"
        )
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
            aiModel = "google/gemini-2.0-flash-001",
            aiEditorialEnabled = false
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
                    contentHtml = """
                        <p>Integration test post content body.</p>
                        <h2 id="example">Example</h2><h3 id="details">Details</h3>
                        <pre><code class="language-kotlin" data-toplog-highlighted=""><span class="hljs-keyword">val</span> n = 1</code></pre>
                        <figure data-toplog-figure=""><img src="/uploads/lake.jpg" alt="A lake"><figcaption>Photo credit</figcaption></figure>
                        <div class="tableWrapper"><table><tbody><tr><th>Language</th></tr><tr><td>Kotlin</td></tr></tbody></table></div>
                        <aside data-toplog-callout="" aria-label="Note"><p>Useful note.</p></aside>
                    """.trimIndent(),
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
        assertTrue(postHtml.contains("""<h2 id="example">Example</h2>"""))
        assertTrue(postHtml.contains("""<code class="language-kotlin" data-toplog-highlighted=""><span class="hljs-keyword">val</span>"""))
        assertTrue(postHtml.contains("<figcaption>Photo credit</figcaption>"))
        assertTrue(postHtml.contains("""<div class="tableWrapper"><table>"""))
        assertTrue(postHtml.contains("""<aside data-toplog-callout="" aria-label="Note">"""))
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
