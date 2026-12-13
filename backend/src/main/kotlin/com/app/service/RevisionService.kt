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
        description: String?, status: PostStatus, userId: Long?, studioContent: String? = null
    ): Long =
        PostRevisions.insert {
            it[postVariantId] = variantId
            it[PostRevisions.title] = title
            it[PostRevisions.slug] = slug
            it[PostRevisions.contentHtml] = contentHtml
            it[PostRevisions.contentJson] = contentJson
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
            .map { row ->
                val html = row[PostRevisions.contentHtml]
                val wordCount = PostContent.wordCount(html)
                PostRevisionDto(
                    id = row[PostRevisions.id].value,
                    postVariantId = variantId,
                    title = row[PostRevisions.title],
                    slug = row[PostRevisions.slug],
                    contentHtml = html,
                    contentJson = row[PostRevisions.contentJson],
                    description = row[PostRevisions.description],
                    status = PostStatus.valueOf(row[PostRevisions.status]),
                    createdByUserId = row[PostRevisions.createdByUserId]?.value,
                    createdByName = row.getOrNull(Users.name),
                    createdAt = row[PostRevisions.createdAt].toString(),
                    wordCount = wordCount,
                    studioContent = row[PostRevisions.studioContent]?.let { Json.decodeFromString<StudioDraftContent>(it) }
                )
            }
    }

    suspend fun getRevision(revisionId: Long, variantId: Long): PostRevisionDto? = dbQuery {
        (PostRevisions leftJoin Users).selectAll()
            .where { (PostRevisions.id eq revisionId) and (PostRevisions.postVariantId eq variantId) }
            .firstOrNull()
            ?.let { row ->
                val html = row[PostRevisions.contentHtml]
                PostRevisionDto(
                    id = row[PostRevisions.id].value,
                    postVariantId = row[PostRevisions.postVariantId].value,
                    title = row[PostRevisions.title],
                    slug = row[PostRevisions.slug],
                    contentHtml = html,
                    contentJson = row[PostRevisions.contentJson],
                    description = row[PostRevisions.description],
                    status = PostStatus.valueOf(row[PostRevisions.status]),
                    createdByUserId = row[PostRevisions.createdByUserId]?.value,
                    createdByName = row.getOrNull(Users.name),
                    createdAt = row[PostRevisions.createdAt].toString(),
                    wordCount = PostContent.wordCount(html),
                    studioContent = row[PostRevisions.studioContent]?.let { Json.decodeFromString<StudioDraftContent>(it) }
                )
            }
    }
}
