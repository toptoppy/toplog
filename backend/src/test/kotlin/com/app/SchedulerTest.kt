package com.app

import com.app.api.dto.ScheduledPostSettingsSnapshot
import com.app.api.dto.StudioDraftContent
import com.app.api.dto.StudioDraftDto
import com.app.api.dto.UpdatePostRequest
import com.app.domain.model.*
import com.app.service.RevisionService
import com.app.service.SchedulerService
import com.app.service.PostService
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.jetbrains.exposed.sql.*
import org.jetbrains.exposed.sql.transactions.transaction
import org.junit.jupiter.api.BeforeAll
import org.junit.jupiter.api.Test
import java.time.Instant
import java.time.temporal.ChronoUnit
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull

class SchedulerTest {

    companion object {
        @BeforeAll
        @JvmStatic
        fun setupDb() {
            Database.connect(
                url = "jdbc:h2:mem:scheduler_test;DB_CLOSE_DELAY=-1;MODE=PostgreSQL",
                driver = "org.h2.Driver"
            )
            transaction {
                SchemaUtils.create(
                    Users,
                    Blogs,
                    Posts,
                    Tags,
                    PostTags,
                    PostVariants,
                    PostRevisions
                )
            }
        }
    }

    @Test
    fun testPublishDuePostsAndBlogIsolation() = runBlocking {
        val now = Instant.now()
        val pastTime = now.minus(15, ChronoUnit.MINUTES)
        val futureTime = now.plus(2, ChronoUnit.HOURS)

        var blog1Id: Long = 0
        var blog2Id: Long = 0
        var post1Id: Long = 0
        var post2Id: Long = 0
        var post3Id: Long = 0
        var variant1DueId: Long = 0
        var variant2FutureId: Long = 0
        var variant3Blog2DueId: Long = 0

        transaction {
            val uId = Users.insert {
                it[email] = "test-scheduler@toppy.dev"
                it[passwordHash] = "hash"
                it[name] = "Scheduler Tester"
                it[role] = UserRole.ADMIN.name
            } get Users.id

            blog1Id = (Blogs.insert {
                it[title] = "Blog 1"
                it[subdomain] = "blog1-sched"
                it[ownerId] = uId
            } get Blogs.id).value

            blog2Id = (Blogs.insert {
                it[title] = "Blog 2"
                it[subdomain] = "blog2-sched"
                it[ownerId] = uId
            } get Blogs.id).value

            // Post 1: Blog 1, due for publishing
            post1Id = (Posts.insert {
                it[blogId] = blog1Id
            } get Posts.id).value

            variant1DueId = (PostVariants.insert {
                it[postId] = post1Id
                it[languageCode] = "en"
                it[slug] = "due-post-1"
                it[title] = "Due Post 1"
                it[contentHtml] = "<p>Due content</p>"
                it[contentJson] = "{}"
                it[status] = PostStatus.SCHEDULED.name
                it[scheduledAt] = pastTime
            } get PostVariants.id).value

            // Post 2: Blog 1, scheduled for future
            post2Id = (Posts.insert {
                it[blogId] = blog1Id
            } get Posts.id).value

            variant2FutureId = (PostVariants.insert {
                it[postId] = post2Id
                it[languageCode] = "en"
                it[slug] = "future-post-2"
                it[title] = "Future Post 2"
                it[contentHtml] = "<p>Future content</p>"
                it[contentJson] = "{}"
                it[status] = PostStatus.SCHEDULED.name
                it[scheduledAt] = futureTime
            } get PostVariants.id).value

            // Post 3: Blog 2, due for publishing
            post3Id = (Posts.insert {
                it[blogId] = blog2Id
            } get Posts.id).value

            variant3Blog2DueId = (PostVariants.insert {
                it[postId] = post3Id
                it[languageCode] = "en"
                it[slug] = "blog2-due-post-3"
                it[title] = "Blog 2 Due Post 3"
                it[contentHtml] = "<p>Blog 2 content</p>"
                it[contentJson] = "{}"
                it[status] = PostStatus.SCHEDULED.name
                it[scheduledAt] = pastTime
            } get PostVariants.id).value
        }

        val scheduler = SchedulerService(
            webhookService = null, revisionService = RevisionService(), pollIntervalMs = 60000L
        )

        // 1. Run publish targeting only Blog 1
        val publishedBlog1 = scheduler.publishDuePosts(targetBlogId = blog1Id)
        assertEquals(1, publishedBlog1, "Should publish exactly 1 due post for Blog 1")

        transaction {
            // Variant 1 (Blog 1, past) should now be PUBLISHED
            val v1 = PostVariants.selectAll().where { PostVariants.id eq variant1DueId }.first()
            assertEquals(PostStatus.PUBLISHED.name, v1[PostVariants.status])
            assertNotNull(v1[PostVariants.publishedAt])
            assertNull(v1[PostVariants.scheduledAt])
            assertEquals(1L, PostRevisions.selectAll().where {
                PostRevisions.postVariantId eq variant1DueId
            }.count())

            // Variant 2 (Blog 1, future) should still be SCHEDULED
            val v2 = PostVariants.selectAll().where { PostVariants.id eq variant2FutureId }.first()
            assertEquals(PostStatus.SCHEDULED.name, v2[PostVariants.status])
            assertNull(v2[PostVariants.publishedAt])
            assertEquals(futureTime.truncatedTo(ChronoUnit.MILLIS), v2[PostVariants.scheduledAt]?.truncatedTo(ChronoUnit.MILLIS))

            // Variant 3 (Blog 2, past) should still be SCHEDULED because we targeted Blog 1
            val v3 = PostVariants.selectAll().where { PostVariants.id eq variant3Blog2DueId }.first()
            assertEquals(PostStatus.SCHEDULED.name, v3[PostVariants.status])
        }

        // 2. Run publish globally (across all blogs)
        val publishedGlobal = scheduler.publishDuePosts()
        assertEquals(1, publishedGlobal, "Should publish the remaining Blog 2 due post")

        transaction {
            val v3After = PostVariants.selectAll().where { PostVariants.id eq variant3Blog2DueId }.first()
            assertEquals(PostStatus.PUBLISHED.name, v3After[PostVariants.status])
            assertNotNull(v3After[PostVariants.publishedAt])
            assertNull(v3After[PostVariants.scheduledAt])
            assertEquals(1L, PostRevisions.selectAll().where {
                PostRevisions.postVariantId eq variant3Blog2DueId
            }.count())
        }

        // 3. Running again immediately should find 0 due posts
        val publishedNone = scheduler.publishDuePosts()
        assertEquals(0, publishedNone, "Should find 0 due posts after all due posts are published")
    }

    @Test
    fun legacyDuplicateScheduledSlugClaimsStayScheduledForEditorResolution() = runBlocking {
        val dueTime = Instant.now().minus(15, ChronoUnit.MINUTES)
        var blogId = 0L
        val variantIds = mutableListOf<Long>()

        transaction {
            val userId = Users.insert {
                it[email] = "legacy-schedule-conflicts@toppy.dev"
                it[passwordHash] = "hash"
                it[name] = "Legacy Schedule Tester"
                it[role] = UserRole.ADMIN.name
            } get Users.id
            blogId = (Blogs.insert {
                it[ownerId] = userId
                it[subdomain] = "legacy-schedule-conflicts"
                it[title] = "Legacy Schedule Conflicts"
            } get Blogs.id).value

            repeat(2) { index ->
                val postId = (Posts.insert { it[Posts.blogId] = blogId } get Posts.id).value
                val variantId = (PostVariants.insert {
                    it[PostVariants.postId] = postId
                    it[PostVariants.languageCode] = "en"
                    it[PostVariants.slug] = "legacy-shared-url"
                    it[PostVariants.title] = "Legacy scheduled story $index"
                    it[PostVariants.contentJson] = "{}"
                    it[PostVariants.contentHtml] = "<p>Scheduled story $index</p>"
                    it[PostVariants.status] = PostStatus.SCHEDULED.name
                    it[PostVariants.scheduledAt] = dueTime
                } get PostVariants.id).value
                variantIds += variantId
            }
        }

        val scheduler = SchedulerService(
            webhookService = null,
            revisionService = RevisionService(),
            pollIntervalMs = 60_000L
        )

        assertEquals(0, scheduler.publishDuePosts(blogId))
        transaction {
            val statuses = PostVariants.selectAll()
                .where { PostVariants.id inList variantIds }
                .map { it[PostVariants.status] }
            assertEquals(listOf(PostStatus.SCHEDULED.name, PostStatus.SCHEDULED.name), statuses)
        }
    }

    @Test
    fun scheduledSettingsVersionConflictLeavesStoryAndSharedSettingsUnchanged() = runBlocking {
        val now = Instant.now()
        val dueTime = now.minus(15, ChronoUnit.MINUTES)
        val reviewedSettings = UpdatePostRequest(featuredImageUrl = "https://images.example.test/reviewed.jpg")
        val originalCover = "https://images.example.test/original.jpg"
        var blogId = 0L
        var postId = 0L
        var variantId = 0L

        transaction {
            val userId = Users.insert {
                it[email] = "stale-schedule-settings@toppy.dev"
                it[passwordHash] = "hash"
                it[name] = "Stale Schedule Tester"
                it[role] = UserRole.ADMIN.name
            } get Users.id
            blogId = (Blogs.insert {
                it[ownerId] = userId
                it[subdomain] = "stale-schedule-settings"
                it[title] = "Stale Schedule Settings"
            } get Blogs.id).value
            postId = (Posts.insert {
                it[Posts.blogId] = blogId
                it[Posts.featuredImageUrl] = originalCover
                it[Posts.updatedAt] = now
            } get Posts.id).value
            variantId = (PostVariants.insert {
                it[PostVariants.postId] = postId
                it[PostVariants.languageCode] = "th"
                it[PostVariants.slug] = "stale-settings-schedule"
                it[PostVariants.title] = "Scheduled story"
                it[PostVariants.contentJson] = "{}"
                it[PostVariants.contentHtml] = "<p>Scheduled story</p>"
                it[PostVariants.status] = PostStatus.SCHEDULED.name
                it[PostVariants.scheduledAt] = dueTime
                it[PostVariants.scheduledPostSettings] = Json.encodeToString(
                    ScheduledPostSettingsSnapshot(
                        settings = reviewedSettings,
                        version = now.toString()
                    )
                )
                it[PostVariants.studioDraft] = Json.encodeToString(
                    StudioDraftDto(
                        revision = "reviewed-revision",
                        savedAt = now.toString(),
                        content = StudioDraftContent(
                            title = "Scheduled story",
                            slug = "stale-settings-schedule",
                            description = "",
                            contentJson = "{}",
                            contentHtml = "<p>Scheduled story</p>",
                            postSettings = reviewedSettings
                        )
                    )
                )
            } get PostVariants.id).value

            // A different editor changed shared settings after the schedule was reviewed.
            Posts.update({ Posts.id eq postId }) {
                it[Posts.featuredImageUrl] = "https://images.example.test/concurrent.jpg"
                it[Posts.updatedAt] = now.plusSeconds(1)
            }
        }

        val revisions = RevisionService()
        val postService = PostService(revisionService = revisions)
        assertEquals(
            true,
            postService.getPostById(postId, blogId, includeStudioDrafts = true)
                ?.variants?.single()?.requiresScheduleReview
        )
        val scheduler = SchedulerService(
            postService = postService,
            revisionService = revisions,
            pollIntervalMs = 60_000L
        )

        assertEquals(0, scheduler.publishDuePosts(blogId))
        transaction {
            val variant = PostVariants.selectAll().where { PostVariants.id eq variantId }.first()
            val post = Posts.selectAll().where { Posts.id eq postId }.first()
            assertEquals(PostStatus.SCHEDULED.name, variant[PostVariants.status])
            assertNull(variant[PostVariants.publishedAt])
            assertEquals(dueTime.truncatedTo(ChronoUnit.MILLIS), variant[PostVariants.scheduledAt]?.truncatedTo(ChronoUnit.MILLIS))
            assertEquals("https://images.example.test/concurrent.jpg", post[Posts.featuredImageUrl])
            assertEquals(0L, PostRevisions.selectAll().where {
                PostRevisions.postVariantId eq variantId
            }.count())
        }
    }

    @Test
    fun legacyScheduleWithAutosavedSettingsWaitsForEditorReview() = runBlocking {
        val now = Instant.now()
        val dueTime = now.minus(15, ChronoUnit.MINUTES)
        val originalCover = "https://images.example.test/original.jpg"
        val autosavedSettings = UpdatePostRequest(featuredImageUrl = "https://images.example.test/autosaved.jpg")
        var blogId = 0L
        var postId = 0L
        var variantId = 0L

        transaction {
            val userId = Users.insert {
                it[email] = "legacy-settings-snapshot@toppy.dev"
                it[passwordHash] = "hash"
                it[name] = "Legacy Settings Tester"
                it[role] = UserRole.ADMIN.name
            } get Users.id
            blogId = (Blogs.insert {
                it[ownerId] = userId
                it[subdomain] = "legacy-settings-snapshot"
                it[title] = "Legacy Settings Snapshot"
            } get Blogs.id).value
            postId = (Posts.insert {
                it[Posts.blogId] = blogId
                it[Posts.featuredImageUrl] = originalCover
                it[Posts.updatedAt] = now
            } get Posts.id).value
            variantId = (PostVariants.insert {
                it[PostVariants.postId] = postId
                it[PostVariants.languageCode] = "en"
                it[PostVariants.slug] = "legacy-settings-schedule"
                it[PostVariants.title] = "Legacy scheduled story"
                it[PostVariants.contentJson] = "{}"
                it[PostVariants.contentHtml] = "<p>Legacy scheduled story</p>"
                it[PostVariants.status] = PostStatus.SCHEDULED.name
                it[PostVariants.scheduledAt] = dueTime
                it[PostVariants.studioDraft] = Json.encodeToString(
                    StudioDraftDto(
                        revision = "later-autosave",
                        savedAt = now.toString(),
                        content = StudioDraftContent(
                            title = "Legacy scheduled story",
                            slug = "legacy-settings-schedule",
                            description = "",
                            contentJson = "{}",
                            contentHtml = "<p>Legacy scheduled story</p>",
                            postSettings = autosavedSettings
                        )
                    )
                )
            } get PostVariants.id).value
        }

        val revisions = RevisionService()
        val postService = PostService(revisionService = revisions)
        assertEquals(
            true,
            postService.getPostById(postId, blogId, includeStudioDrafts = true)
                ?.variants?.single()?.requiresScheduleReview
        )
        val scheduler = SchedulerService(
            postService = postService,
            revisionService = revisions,
            pollIntervalMs = 60_000L
        )

        assertEquals(0, scheduler.publishDuePosts(blogId))
        transaction {
            val variant = PostVariants.selectAll().where { PostVariants.id eq variantId }.first()
            val post = Posts.selectAll().where { Posts.id eq postId }.first()
            assertEquals(PostStatus.SCHEDULED.name, variant[PostVariants.status])
            assertNull(variant[PostVariants.publishedAt])
            assertEquals(dueTime.truncatedTo(ChronoUnit.MILLIS), variant[PostVariants.scheduledAt]?.truncatedTo(ChronoUnit.MILLIS))
            assertEquals(originalCover, post[Posts.featuredImageUrl])
            assertEquals(0L, PostRevisions.selectAll().where {
                PostRevisions.postVariantId eq variantId
            }.count())
        }
    }
}
