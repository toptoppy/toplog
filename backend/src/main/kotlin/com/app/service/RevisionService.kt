package com.app.service

import com.app.api.dto.PostRevisionDto
import com.app.api.dto.StudioDraftContent
import com.app.domain.model.*
import com.app.infrastructure.database.DatabaseFactory.dbQuery
import org.jetbrains.exposed.sql.*
import org.jetbrains.exposed.sql.SqlExpressionBuilder.eq
import kotlinx.serialization.json.Json
import java.time.Instant

class RevisionService {

    internal fun insertRevision(
        variantId: Long, title: String, slug: String, contentHtml: String, contentJson: String,
        description: String?, status: PostStatus, userId: Long?, studioContent: String? = null,
        subtitle: String? = null
    ): Long =
        PostRevisions.insert {
            it[postVariantId] = variantId
            it[PostRevisions.title] = title
            it[PostRevisions.slug] = slug
            it[PostRevisions.contentHtml] = contentHtml
            it[PostRevisions.contentJson] = contentJson
            it[PostRevisions.subtitle] = subtitle
            it[PostRevisions.description] = description
            it[PostRevisions.status] = status.name
            it[PostRevisions.studioContent] = studioContent
            it[createdByUserId] = userId
            it[createdAt] = Instant.now()
        }.get(PostRevisions.id).value

    suspend fun listRevisions(variantId: Long): List<PostRevisionDto> = dbQuery {
        (PostRevisions leftJoin Users).selectAll()
            .where { PostRevisions.postVariantId eq variantId }
            .orderBy(PostRevisions.createdAt to SortOrder.DESC)
            .limit(30)
            .map { it.toPostRevisionDto(variantId) }
    }

    suspend fun getRevision(revisionId: Long, variantId: Long): PostRevisionDto? = dbQuery {
        (PostRevisions leftJoin Users).selectAll()
            .where { (PostRevisions.id eq revisionId) and (PostRevisions.postVariantId eq variantId) }
            .firstOrNull()
            ?.let { it.toPostRevisionDto(variantId) }
    }

    private fun ResultRow.toPostRevisionDto(variantId: Long): PostRevisionDto {
        val html = this[PostRevisions.contentHtml]
        return PostRevisionDto(
            id = this[PostRevisions.id].value,
            postVariantId = variantId,
            title = this[PostRevisions.title],
            slug = this[PostRevisions.slug],
            subtitle = this[PostRevisions.subtitle],
            contentHtml = html,
            contentJson = this[PostRevisions.contentJson],
            description = this[PostRevisions.description],
            status = PostStatus.valueOf(this[PostRevisions.status]),
            createdByUserId = this[PostRevisions.createdByUserId]?.value,
            createdByName = getOrNull(Users.name),
            createdAt = this[PostRevisions.createdAt].toString(),
            wordCount = PostContent.wordCount(html),
            studioContent = this[PostRevisions.studioContent]?.let { Json.decodeFromString<StudioDraftContent>(it) }
        )
    }
}
