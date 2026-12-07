package com.app.service

import com.app.api.dto.*
import com.app.config.AppConfig
import com.app.domain.model.*
import com.app.infrastructure.database.DatabaseFactory.dbQuery
import org.jetbrains.exposed.sql.*
import org.jetbrains.exposed.sql.SqlExpressionBuilder.eq
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

class PostService(
    private val webhookService: WebhookService? = null,
    private val revisionService: RevisionService? = null,
    private val config: AppConfig? = null
) {
    val supportedLanguages: List<String> = config?.supportedLanguages ?: listOf("en", "th")
    private val dateFormatter = DateTimeFormatter.ofPattern("MMMM d, yyyy", Locale.ENGLISH)
        .withZone(ZoneId.of("UTC"))
    private val isoFormatter = DateTimeFormatter.ISO_INSTANT
    private val seriesSlugPattern = Regex("[a-z0-9]+(?:-[a-z0-9]+)*")

    private fun normalizeSeries(slug: String?, title: String?, order: Int?): PostSeriesDto? {
        if (slug.isNullOrBlank()) {
            require(title.isNullOrBlank() && order == null) { "Set a series slug before adding a title or order" }
            return null
        }
        val cleanSlug = slug.trim().lowercase()
        require(cleanSlug.length <= 255 && seriesSlugPattern.matches(cleanSlug)) { "Series slug must use letters, digits and single hyphens" }
        val cleanTitle = title?.trim().orEmpty()
        require(cleanTitle.isNotEmpty() && cleanTitle.length <= 255) { "Series title must contain 1–255 characters" }
        require(order == null || order > 0) { "Series order must be a positive integer" }
        return PostSeriesDto(cleanSlug, cleanTitle, order)
    }

    private fun ResultRow.postSeries(): PostSeriesDto? {
        if (this[Posts.isPage]) return null
        val slug = this[Posts.seriesSlug] ?: return null
        val title = this[Posts.seriesTitle] ?: return null
        return PostSeriesDto(slug, title, this[Posts.seriesOrder])
    }

    suspend fun listPosts(
        blogId: Long,
        languageCode: String? = null,
        status: PostStatus? = null,
        isPage: Boolean? = null
    ): List<PostListItemDto> = dbQuery {
        val blog = Blogs.selectAll().where { Blogs.id eq blogId }.singleOrNull()
        val defaultLang = blog?.get(Blogs.defaultLanguage) ?: "en"

        var postQuery = Posts.selectAll().where { Posts.blogId eq blogId }
        if (isPage != null) {
            postQuery = postQuery.andWhere { Posts.isPage eq isPage }
        }

        val allPosts = postQuery.orderBy(Posts.createdAt to SortOrder.DESC).toList()
        if (allPosts.isEmpty()) return@dbQuery emptyList()

        val postIds = allPosts.map { it[Posts.id].value }

        val variantsByPost = PostVariants.selectAll()
            .where { PostVariants.postId inList postIds }
            .map { it.toPostVariant() }
            .groupBy { it.postId }

        val tagsByPost = (PostTags innerJoin Tags).selectAll()
            .where { PostTags.postId inList postIds }
            .groupBy(
                keySelector = { it[PostTags.postId].value },
                valueTransform = { tagRow ->
                    TagDto(
                        id = tagRow[Tags.id].value,
                        blogId = tagRow[Tags.blogId].value,
                        name = tagRow[Tags.name],
                        slug = tagRow[Tags.slug],
                        color = tagRow[Tags.color]
                    )
                }
            )

        allPosts.mapNotNull { row ->
            val postId = row[Posts.id].value
            val postVariants = variantsByPost[postId] ?: emptyList()
            if (postVariants.isEmpty()) return@mapNotNull null

            if (languageCode != null && postVariants.none { it.languageCode.equals(languageCode, ignoreCase = true) }) {
                return@mapNotNull null
            }

            val primaryVariant = when {
                languageCode != null -> postVariants.find { it.languageCode.equals(languageCode, ignoreCase = true) }
                else -> postVariants.find { it.languageCode == defaultLang } ?: postVariants.firstOrNull()
            }

            if (status != null) {
                if (languageCode != null) {
                    if (primaryVariant?.status != status) return@mapNotNull null
                } else {
                    if (postVariants.none { it.status == status }) return@mapNotNull null
                }
            }

            PostListItemDto(
                id = postId,
                blogId = row[Posts.blogId].value,
                isFeatured = row[Posts.isFeatured],
                isPage = row[Posts.isPage],
                featuredImageUrl = row[Posts.featuredImageUrl],
                createdAt = row[Posts.createdAt].toString(),
                variant = primaryVariant?.toDto(),
                variants = postVariants.map { it.toSummaryDto() },
                tags = tagsByPost[postId] ?: emptyList()
            )
        }
    }

    suspend fun searchPublishedPosts(
        blogId: Long,
        rawQuery: String,
        languageCode: String? = null,
        tagSlug: String? = null,
        limit: Int = 20
    ): List<SearchResultItemDto> = dbQuery {
        val q = rawQuery.trim().lowercase()
        val cleanTag = tagSlug?.trim()?.lowercase()?.ifEmpty { null }
        if (q.isBlank() && cleanTag == null) return@dbQuery emptyList()

        val likePattern = "%$q%"
        var query = if (cleanTag != null) {
            (Posts innerJoin PostVariants innerJoin PostTags innerJoin Tags).selectAll()
                .where {
                    (Posts.blogId eq blogId) and
                    (Tags.blogId eq blogId) and
                    (Tags.slug eq cleanTag) and
                    (PostVariants.status eq PostStatus.PUBLISHED.name)
                }
        } else {
            (Posts innerJoin PostVariants).selectAll()
                .where {
                    (Posts.blogId eq blogId) and
                    (PostVariants.status eq PostStatus.PUBLISHED.name)
                }
        }

        if (q.isNotBlank()) {
            query = query.andWhere {
                (PostVariants.title.lowerCase() like likePattern) or
                (PostVariants.description.lowerCase() like likePattern) or
                (PostVariants.contentHtml.lowerCase() like likePattern)
            }
        }

        if (languageCode != null) {
            query = query.andWhere { PostVariants.languageCode eq languageCode }
        }

        query.orderBy(PostVariants.publishedAt to SortOrder.DESC)
            .limit(limit)
            .map { row ->
                val postId = row[Posts.id].value
                val tags = (PostTags innerJoin Tags).selectAll()
                    .where { PostTags.postId eq postId }
                    .map { it[Tags.name] }

                SearchResultItemDto(
                    id = postId,
                    title = row[PostVariants.title],
                    slug = row[PostVariants.slug],
                    description = row[PostVariants.description],
                    featuredImageUrl = row[Posts.featuredImageUrl],
                    publishedAt = row[PostVariants.publishedAt]?.toString(),
                    tags = tags
                )
            }
    }

    suspend fun listPublicPosts(
        blogId: Long,
        languageCode: String? = null,
        tagSlug: String? = null,
        isFeatured: Boolean? = null,
        limit: Int = 50,
        offset: Long = 0
    ): List<PublicPostListItemDto> = dbQuery {
        val cleanTag = tagSlug?.trim()?.lowercase()?.ifEmpty { null }
        val cleanLang = languageCode?.trim()?.lowercase()?.ifEmpty { null }

        var query = if (cleanTag != null) {
            (Posts innerJoin PostVariants innerJoin PostTags innerJoin Tags).selectAll()
                .where {
                    (Posts.blogId eq blogId) and
                    (Posts.isPage eq false) and
                    (Tags.blogId eq blogId) and
                    (Tags.slug eq cleanTag) and
                    (PostVariants.status eq PostStatus.PUBLISHED.name)
                }
        } else {
            (Posts innerJoin PostVariants).selectAll()
                .where {
                    (Posts.blogId eq blogId) and
                    (Posts.isPage eq false) and
                    (PostVariants.status eq PostStatus.PUBLISHED.name)
                }
        }

        if (cleanLang != null) {
            query = query.andWhere { PostVariants.languageCode eq cleanLang }
        }
        if (isFeatured != null) {
            query = query.andWhere { Posts.isFeatured eq isFeatured }
        }

        query.orderBy(PostVariants.publishedAt to SortOrder.DESC)
            .limit(limit)
            .offset(offset)
            .map { row ->
                val postId = row[Posts.id].value
                rowToPublicPostListItem(row, postId)
            }
    }

    suspend fun getRelatedPosts(
        blogId: Long,
        currentPostId: Long,
        tagIds: List<Long> = emptyList(),
        limit: Int = 3,
        languageCode: String? = null
    ): List<PublicPostListItemDto> = dbQuery {
        if (tagIds.isEmpty() || limit <= 0) return@dbQuery emptyList()
        val cleanLang = languageCode?.trim()?.lowercase()?.ifEmpty { null }
        val sharedTags = PostTags.tagId.countDistinct()
        val lastPublished = PostVariants.publishedAt.max()
        var candidates = (Posts innerJoin PostVariants innerJoin PostTags innerJoin Tags)
            .select(Posts.id, sharedTags, lastPublished)
            .where {
                (Posts.blogId eq blogId) and (Tags.blogId eq blogId) and
                    (Posts.id neq currentPostId) and (Posts.isPage eq false) and
                    (PostVariants.status eq PostStatus.PUBLISHED.name) and (PostTags.tagId inList tagIds)
            }
        if (cleanLang != null) candidates = candidates.andWhere { PostVariants.languageCode eq cleanLang }

        val rankedIds = candidates.groupBy(Posts.id)
            .orderBy(sharedTags to SortOrder.DESC, lastPublished to SortOrder.DESC_NULLS_LAST, Posts.id to SortOrder.ASC)
            .limit(limit)
            .map { it[Posts.id].value }
        if (rankedIds.isEmpty()) return@dbQuery emptyList()

        var variants = (Posts innerJoin PostVariants).selectAll().where {
            (Posts.id inList rankedIds) and (Posts.blogId eq blogId) and (PostVariants.status eq PostStatus.PUBLISHED.name)
        }
        if (cleanLang != null) variants = variants.andWhere { PostVariants.languageCode eq cleanLang }
        val variantPerPost = variants
            .orderBy(PostVariants.publishedAt to SortOrder.DESC_NULLS_LAST, PostVariants.languageCode to SortOrder.ASC)
            .distinctBy { it[Posts.id].value }
            .associateBy { it[Posts.id].value }
        rankedIds.mapNotNull { postId -> variantPerPost[postId]?.let { rowToPublicPostListItem(it, postId) } }
    }

    suspend fun getPublicSeries(blogId: Long, slug: String, languageCode: String?): PublicSeriesDto? = dbQuery {
        val cleanSlug = slug.trim().lowercase()
        if (!seriesSlugPattern.matches(cleanSlug) || cleanSlug.length > 255) return@dbQuery null
        var query = (Posts innerJoin PostVariants).selectAll().where {
            (Posts.blogId eq blogId) and (Posts.seriesSlug eq cleanSlug) and
                (Posts.isPage eq false) and (PostVariants.status eq PostStatus.PUBLISHED.name)
        }
        languageCode?.trim()?.lowercase()?.takeIf { it.isNotEmpty() }?.let { lang ->
            query = query.andWhere { PostVariants.languageCode eq lang }
        }
        val posts = query.orderBy(
            Posts.seriesOrder to SortOrder.ASC_NULLS_LAST,
            PostVariants.publishedAt to SortOrder.ASC_NULLS_LAST,
            Posts.id to SortOrder.ASC,
            PostVariants.languageCode to SortOrder.ASC
        ).map { row -> rowToPublicPostListItem(row, row[Posts.id].value) }
        val series = posts.firstOrNull()?.series ?: return@dbQuery null
        PublicSeriesDto(series.slug, series.title, posts)
    }

    suspend fun hasSeriesOrderConflict(blogId: Long, postId: Long, slug: String, order: Int): Boolean = dbQuery {
        require(seriesSlugPattern.matches(slug) && slug.length <= 255 && order > 0) { "Invalid series slug or order" }
        if (!Posts.selectAll().where { (Posts.id eq postId) and (Posts.blogId eq blogId) }.any()) {
            throw NoSuchElementException("Post not found")
        }
        Posts.selectAll().where {
            (Posts.blogId eq blogId) and (Posts.id neq postId) and (Posts.isPage eq false) and
                (Posts.seriesSlug eq slug) and (Posts.seriesOrder eq order)
        }.limit(1).any()
    }

    private fun rowToPublicPostListItem(row: ResultRow, postId: Long): PublicPostListItemDto {
        val tags = (PostTags innerJoin Tags).selectAll()
            .where { (PostTags.postId eq postId) and (Tags.blogId eq row[Posts.blogId].value) }
            .map { tagRow ->
                TagDto(
                    id = tagRow[Tags.id].value,
                    blogId = tagRow[Tags.blogId].value,
                    name = tagRow[Tags.name],
                    slug = tagRow[Tags.slug],
                    color = tagRow[Tags.color]
                )
            }

        val publishedAt = row[PostVariants.publishedAt]
        val contentHtml = row[PostVariants.contentHtml]
        val title = row[PostVariants.title]
        val languageCode = row[PostVariants.languageCode]

        return PublicPostListItemDto(
            id = postId,
            slug = row[PostVariants.slug],
            title = title,
            description = PostContent.effectiveExcerpt(title, row[PostVariants.description], contentHtml, languageCode),
            isFeatured = row[Posts.isFeatured],
            isPage = row[Posts.isPage],
            featuredImageUrl = row[Posts.featuredImageUrl],
            publishedAt = publishedAt?.let { isoFormatter.format(it) },
            publishedAtFormatted = publishedAt?.let { dateFormatter.format(it) },
            readingTimeMinutes = PostContent.readingTimeMinutes(PostContent.wordCount(contentHtml)),
            tags = tags,
            languageCode = languageCode,
            series = row.postSeries()
        )
    }

    suspend fun getPublicPostBySlug(
        blogId: Long,
        slug: String,
        languageCode: String? = null
    ): PublicPostDetailDto? = dbQuery {
        val cleanSlug = slug.trim().lowercase()
        val cleanLang = languageCode?.trim()?.lowercase()?.ifEmpty { null }

        var query = (Posts innerJoin PostVariants).selectAll()
            .where {
                (Posts.blogId eq blogId) and
                (PostVariants.slug eq cleanSlug) and
                (PostVariants.status eq PostStatus.PUBLISHED.name)
            }

        if (cleanLang != null) {
            query = query.andWhere { PostVariants.languageCode eq cleanLang }
        }

        val row = query.firstOrNull() ?: return@dbQuery null
        val postId = row[Posts.id].value

        val tags = (PostTags innerJoin Tags).selectAll()
            .where { (PostTags.postId eq postId) and (Tags.blogId eq blogId) }
            .map { tagRow ->
                TagDto(
                    id = tagRow[Tags.id].value,
                    blogId = tagRow[Tags.blogId].value,
                    name = tagRow[Tags.name],
                    slug = tagRow[Tags.slug],
                    color = tagRow[Tags.color]
                )
            }

        val publishedAt = row[PostVariants.publishedAt]
        val contentHtml = row[PostVariants.contentHtml]
        val wordCount = PostContent.wordCount(contentHtml)
        val title = row[PostVariants.title]
        val languageCode = row[PostVariants.languageCode]

        val relatedPosts = getRelatedPosts(
            blogId = blogId,
            currentPostId = postId,
            tagIds = tags.map { it.id },
            limit = 3,
            languageCode = languageCode
        )

        val alternateLanguages = PostVariants.selectAll()
            .where {
                (PostVariants.postId eq postId) and
                (PostVariants.status eq PostStatus.PUBLISHED.name)
            }
            .orderBy(PostVariants.languageCode to SortOrder.ASC)
            .map { varRow ->
                PostAlternateLanguageDto(
                    languageCode = varRow[PostVariants.languageCode],
                    slug = varRow[PostVariants.slug],
                    title = varRow[PostVariants.title]
                )
            }

        PublicPostDetailDto(
            id = postId,
            slug = row[PostVariants.slug],
            title = title,
            description = PostContent.effectiveExcerpt(title, row[PostVariants.description], contentHtml, languageCode),
            contentHtml = contentHtml,
            contentJson = row[PostVariants.contentJson],
            isFeatured = row[Posts.isFeatured],
            isPage = row[Posts.isPage],
            featuredImageUrl = row[Posts.featuredImageUrl],
            canonicalUrl = row[Posts.canonicalUrl],
            publishedAt = publishedAt?.let { isoFormatter.format(it) },
            publishedAtFormatted = publishedAt?.let { dateFormatter.format(it) },
            readingTimeMinutes = PostContent.readingTimeMinutes(wordCount),
            wordCount = wordCount,
            tags = tags,
            languageCode = languageCode,
            relatedPosts = relatedPosts,
            alternateLanguages = alternateLanguages,
            modifiedAt = isoFormatter.format(maxOf(row[Posts.updatedAt], row[PostVariants.updatedAt])),
            series = row.postSeries()
        )
    }

    suspend fun getPostById(postId: Long, blogId: Long): PostDto? = dbQuery {
        val postRow = Posts.selectAll()
            .where { (Posts.id eq postId) and (Posts.blogId eq blogId) }
            .firstOrNull() ?: return@dbQuery null

        val variants = PostVariants.selectAll()
            .where { PostVariants.postId eq postId }
            .map { it.toPostVariant().toDto() }

        val tags = (PostTags innerJoin Tags).selectAll()
            .where { PostTags.postId eq postId }
            .map {
                TagDto(
                    id = it[Tags.id].value,
                    blogId = it[Tags.blogId].value,
                    name = it[Tags.name],
                    slug = it[Tags.slug],
                    color = it[Tags.color]
                )
            }

        PostDto(
            id = postRow[Posts.id].value,
            blogId = postRow[Posts.blogId].value,
            isFeatured = postRow[Posts.isFeatured],
            isPage = postRow[Posts.isPage],
            featuredImageUrl = postRow[Posts.featuredImageUrl],
            canonicalUrl = postRow[Posts.canonicalUrl],
            createdAt = postRow[Posts.createdAt].toString(),
            updatedAt = postRow[Posts.updatedAt].toString(),
            variants = variants,
            tags = tags,
            seriesSlug = postRow[Posts.seriesSlug],
            seriesTitle = postRow[Posts.seriesTitle],
            seriesOrder = postRow[Posts.seriesOrder]
        )
    }

    suspend fun createPost(blogId: Long, request: CreatePostRequest): PostDto {
        val now = Instant.now()
        val series = normalizeSeries(request.seriesSlug, request.seriesTitle, request.seriesOrder)
        val lang = request.languageCode.trim().lowercase()
        require(supportedLanguages.contains(lang)) {
            "Language '$lang' is not supported. Supported languages: ${supportedLanguages.joinToString(", ")}"
        }
        val slug = request.slug.trim().lowercase()

        val postId = dbQuery {
            val scheduledInstant = request.scheduledAt?.let { runCatching { Instant.parse(it) }.getOrNull() }
            val publishedInstant = request.publishedAt?.let { runCatching { Instant.parse(it) }.getOrNull() }

            // 1. Insert Base Post
            val pId = Posts.insert {
                it[Posts.blogId] = blogId
                it[Posts.isFeatured] = request.isFeatured
                it[Posts.isPage] = request.isPage
                it[Posts.featuredImageUrl] = request.featuredImageUrl
                it[Posts.seriesSlug] = series?.slug
                it[Posts.seriesTitle] = series?.title
                it[Posts.seriesOrder] = series?.order
                it[Posts.createdAt] = now
                it[Posts.updatedAt] = now
            } get Posts.id

            // 2. Insert Initial Variant
            PostVariants.insert {
                it[PostVariants.postId] = pId
                it[PostVariants.languageCode] = lang
                it[PostVariants.slug] = slug
                it[PostVariants.title] = request.title.trim()
                it[PostVariants.description] = request.description
                it[PostVariants.contentJson] = request.contentJson
                it[PostVariants.contentHtml] = request.contentHtml
                it[PostVariants.status] = request.status.name
                it[PostVariants.publishedAt] = if (request.status == PostStatus.PUBLISHED) (publishedInstant ?: now) else null
                it[PostVariants.scheduledAt] = scheduledInstant
                it[PostVariants.updatedAt] = now
            }

            // 3. Link Tags
            for (tagId in request.tagIds) {
                PostTags.insert {
                    it[PostTags.postId] = pId
                    it[PostTags.tagId] = tagId
                }
            }

            pId.value
        }

        val createdPost = getPostById(postId, blogId)!!
        val primaryVariant = createdPost.variants.firstOrNull()
        if (primaryVariant != null) {
            val event = if (primaryVariant.status == PostStatus.PUBLISHED) "post.published" else "post.created"
            webhookService?.dispatch(blogId, event, buildPostVariantPayload(event, blogId, postId, primaryVariant))
        }

        return createdPost
    }

    suspend fun updatePostBase(postId: Long, blogId: Long, request: UpdatePostRequest): PostDto {
        val now = Instant.now()
        val series = normalizeSeries(request.seriesSlug, request.seriesTitle, request.seriesOrder)
        val seriesChanged = dbQuery {
            val target = (Posts.id eq postId) and (Posts.blogId eq blogId)
            val current = Posts.selectAll().where { target }.firstOrNull() ?: throw NoSuchElementException("Post not found")
            val changeSeries = request.seriesSlug != null &&
                (current[Posts.seriesSlug] != series?.slug || current[Posts.seriesTitle] != series?.title ||
                    current[Posts.seriesOrder] != series?.order)

            Posts.update({ target }) {
                request.isFeatured?.let { f -> it[Posts.isFeatured] = f }
                request.isPage?.let { p -> it[Posts.isPage] = p }
                request.featuredImageUrl?.let { img -> it[Posts.featuredImageUrl] = img }
                request.canonicalUrl?.let { c -> it[Posts.canonicalUrl] = c }
                if (changeSeries) {
                    it[Posts.seriesSlug] = series?.slug
                    it[Posts.seriesTitle] = series?.title
                    it[Posts.seriesOrder] = series?.order
                }
                it[Posts.updatedAt] = now
            }

            if (request.tagIds != null) {
                PostTags.deleteWhere { PostTags.postId eq postId }
                for (tagId in request.tagIds) {
                    PostTags.insert {
                        it[PostTags.postId] = postId
                        it[PostTags.tagId] = tagId
                    }
                }
            }
            changeSeries
        }
        val updated = getPostById(postId, blogId) ?: throw NoSuchElementException("Post not found")
        if (seriesChanged) {
            updated.variants.firstOrNull { it.status == PostStatus.PUBLISHED }?.let { variant ->
                webhookService?.dispatch(blogId, "post.updated", buildPostVariantPayload("post.updated", blogId, postId, variant))
            }
        }
        return updated
    }

    suspend fun saveVariant(
        postId: Long,
        blogId: Long,
        languageCode: String,
        request: UpdateVariantRequest,
        userId: Long? = null
    ): PostVariantDto {
        val now = Instant.now()
        val lang = languageCode.trim().lowercase()
        require(supportedLanguages.contains(lang)) {
            "Language '$lang' is not supported. Supported languages: ${supportedLanguages.joinToString(", ")}"
        }
        val slug = request.slug.trim().lowercase()
        val scheduledInstant = request.scheduledAt?.let { runCatching { Instant.parse(it) }.getOrNull() }
        val publishedInstant = request.publishedAt?.let { runCatching { Instant.parse(it) }.getOrNull() }

        // Ensure post belongs to blog
        val post = getPostById(postId, blogId) ?: throw NoSuchElementException("Post not found")

        dbQuery {
            val existingVariant = PostVariants.selectAll()
                .where { (PostVariants.postId eq postId) and (PostVariants.languageCode eq lang) }
                .firstOrNull()

            if (existingVariant == null) {
                PostVariants.insert {
                    it[PostVariants.postId] = postId
                    it[PostVariants.languageCode] = lang
                    it[PostVariants.slug] = slug
                    it[PostVariants.title] = request.title.trim()
                    it[PostVariants.description] = request.description
                    it[PostVariants.contentJson] = request.contentJson ?: "{}"
                    it[PostVariants.contentHtml] = request.contentHtml ?: ""
                    val st = request.status ?: PostStatus.DRAFT
                    it[PostVariants.status] = st.name
                    it[PostVariants.publishedAt] = if (st == PostStatus.PUBLISHED) (publishedInstant ?: now) else null
                    it[PostVariants.scheduledAt] = if (st == PostStatus.SCHEDULED) scheduledInstant else null
                    it[PostVariants.updatedAt] = now
                }
            } else {
                PostVariants.update({ (PostVariants.postId eq postId) and (PostVariants.languageCode eq lang) }) {
                    it[PostVariants.slug] = slug
                    it[PostVariants.title] = request.title.trim()
                    request.description?.let { d -> it[PostVariants.description] = d }
                    request.contentJson?.let { j -> it[PostVariants.contentJson] = j }
                    request.contentHtml?.let { h -> it[PostVariants.contentHtml] = h }
                    request.status?.let { s ->
                        it[PostVariants.status] = s.name
                        if (s == PostStatus.PUBLISHED) {
                            it[PostVariants.publishedAt] = publishedInstant ?: existingVariant[PostVariants.publishedAt] ?: now
                            it[PostVariants.scheduledAt] = null
                        } else if (s == PostStatus.SCHEDULED) {
                            if (scheduledInstant != null) {
                                it[PostVariants.scheduledAt] = scheduledInstant
                            }
                            it[PostVariants.publishedAt] = null
                        } else if (s == PostStatus.DRAFT) {
                            it[PostVariants.scheduledAt] = null
                        }
                    }
                    if (request.status == null && scheduledInstant != null) {
                        it[PostVariants.scheduledAt] = scheduledInstant
                    }
                    if (request.status == null && publishedInstant != null) {
                        it[PostVariants.publishedAt] = publishedInstant
                    }
                    it[PostVariants.updatedAt] = now
                }
            }
        }

        val savedVariant = dbQuery {
            PostVariants.selectAll()
                .where { (PostVariants.postId eq postId) and (PostVariants.languageCode eq lang) }
                .first()
                .toPostVariant()
                .toDto()
        }

        // Automatic revision snapshot for version control
        revisionService?.createRevision(
            variantId = savedVariant.id,
            title = savedVariant.title,
            slug = savedVariant.slug,
            contentHtml = savedVariant.contentHtml,
            contentJson = savedVariant.contentJson,
            description = savedVariant.description,
            status = savedVariant.status,
            userId = userId
        )

        val event = if (savedVariant.status == PostStatus.PUBLISHED) "post.published" else "post.updated"
        webhookService?.dispatch(blogId, event, buildPostVariantPayload(event, blogId, postId, savedVariant))

        return savedVariant
    }

    suspend fun getVariantByLanguage(postId: Long, languageCode: String): PostVariantDto? = dbQuery {
        PostVariants.selectAll()
            .where { (PostVariants.postId eq postId) and (PostVariants.languageCode eq languageCode.trim().lowercase()) }
            .firstOrNull()
            ?.toPostVariant()
            ?.toDto()
    }

    suspend fun deletePost(postId: Long, blogId: Long): Boolean {
        val deleted = dbQuery {
            Posts.deleteWhere { (Posts.id eq postId) and (Posts.blogId eq blogId) } > 0
        }
        if (deleted) {
            webhookService?.dispatch(
                blogId,
                "post.deleted",
                """{"event":"post.deleted","blog_id":$blogId,"post_id":$postId}"""
            )
        }
        return deleted
    }

    suspend fun duplicatePost(postId: Long, blogId: Long): PostDto {
        val original = getPostById(postId, blogId) ?: throw NoSuchElementException("Post not found")
        val now = Instant.now()
        val copySuffix = System.currentTimeMillis().toString().takeLast(4)

        val newPostId = dbQuery {
            val newPId = Posts.insert {
                it[Posts.blogId] = blogId
                it[Posts.isFeatured] = false
                it[Posts.isPage] = original.isPage
                it[Posts.featuredImageUrl] = original.featuredImageUrl
                it[Posts.canonicalUrl] = original.canonicalUrl
                it[Posts.createdAt] = now
                it[Posts.updatedAt] = now
            } get Posts.id

            // Duplicate variants as DRAFT with -copy suffix
            for (v in original.variants) {
                val newSlug = "${v.slug}-copy-$copySuffix"
                PostVariants.insert {
                    it[PostVariants.postId] = newPId
                    it[PostVariants.languageCode] = v.languageCode
                    it[PostVariants.slug] = newSlug
                    it[PostVariants.title] = "${v.title} (Copy)"
                    it[PostVariants.description] = v.description
                    it[PostVariants.contentJson] = v.contentJson
                    it[PostVariants.contentHtml] = v.contentHtml
                    it[PostVariants.status] = PostStatus.DRAFT.name
                    it[PostVariants.publishedAt] = null
                    it[PostVariants.scheduledAt] = null
                    it[PostVariants.updatedAt] = now
                }
            }

            // Duplicate tags
            for (t in original.tags) {
                PostTags.insert {
                    it[PostTags.postId] = newPId
                    it[PostTags.tagId] = t.id
                }
            }

            newPId.value
        }

        return getPostById(newPostId, blogId)!!
    }

    private fun buildPostVariantPayload(
        event: String,
        blogId: Long,
        postId: Long,
        variant: PostVariantDto
    ): String {
        val publishedAtVal = if (variant.publishedAt != null) "\"${variant.publishedAt}\"" else "null"
        return """
            {
              "event": "$event",
              "blog_id": $blogId,
              "post_id": $postId,
              "language": "${variant.languageCode}",
              "title": ${jsonEscape(variant.title)},
              "slug": "${variant.slug}",
              "status": "${variant.status}",
              "published_at": $publishedAtVal,
              "updated_at": "${variant.updatedAt}"
            }
        """.trimIndent()
    }

    private fun jsonEscape(str: String): String {
        return "\"" + str.replace("\\", "\\\\")
            .replace("\"", "\\\"")
            .replace("\n", "\\n")
            .replace("\r", "\\r")
            .replace("\t", "\\t") + "\""
    }

    private fun ResultRow.toPostVariant(): PostVariant = PostVariant(
        id = this[PostVariants.id].value,
        postId = this[PostVariants.postId].value,
        languageCode = this[PostVariants.languageCode],
        slug = this[PostVariants.slug],
        title = this[PostVariants.title],
        description = this[PostVariants.description],
        contentJson = this[PostVariants.contentJson],
        contentHtml = this[PostVariants.contentHtml],
        status = PostStatus.valueOf(this[PostVariants.status]),
        publishedAt = this[PostVariants.publishedAt],
        scheduledAt = this[PostVariants.scheduledAt],
        updatedAt = this[PostVariants.updatedAt]
    )

    private fun PostVariant.toDto(): PostVariantDto {
        val words = PostContent.wordCount(contentHtml)
        return PostVariantDto(
            id = this.id,
            postId = this.postId,
            languageCode = this.languageCode,
            slug = this.slug,
            title = this.title,
            description = this.description,
            contentJson = this.contentJson,
            contentHtml = this.contentHtml,
            status = this.status,
            publishedAt = this.publishedAt?.toString(),
            scheduledAt = this.scheduledAt?.toString(),
            updatedAt = this.updatedAt.toString(),
            readingTimeMinutes = PostContent.readingTimeMinutes(words),
            wordCount = words
        )
    }

    private fun PostVariant.toSummaryDto(): PostVariantSummaryDto {
        val words = PostContent.wordCount(contentHtml)
        return PostVariantSummaryDto(
            id = this.id,
            postId = this.postId,
            languageCode = this.languageCode,
            slug = this.slug,
            title = this.title,
            status = this.status,
            publishedAt = this.publishedAt?.toString(),
            scheduledAt = this.scheduledAt?.toString(),
            wordCount = words
        )
    }
}
