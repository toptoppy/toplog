package com.app.service

import com.app.domain.model.Blogs
import com.app.domain.model.PostStatus
import com.app.domain.model.PostVariants
import com.app.domain.model.Posts
import com.app.domain.model.ReaderPaths
import org.jetbrains.exposed.sql.*
import org.jetbrains.exposed.sql.SqlExpressionBuilder.eq
import org.jetbrains.exposed.sql.SqlExpressionBuilder.neq

/**
 * Serializes and validates every write that claims a public story URL.
 * Call these methods inside the same transaction as the publication write.
 */
internal object PublicationSlugPolicy {
    fun lockBlog(blogId: Long) {
        Blogs.selectAll().where { Blogs.id eq blogId }.forUpdate().firstOrNull()
            ?: throw NoSuchElementException("Blog not found")
    }

    fun validate(
        blogId: Long,
        postId: Long?,
        language: String,
        title: String,
        slug: String,
        existingVariant: ResultRow? = null,
        allowExistingPublicSlug: Boolean = true
    ) {
        require(title.isNotBlank() && slug.isNotBlank()) { "Add a title and a URL slug before publishing" }
        require(!ReaderPaths.isReservedSlug(slug)) { "This URL is reserved. Choose another slug." }

        val samePublicSlug = allowExistingPublicSlug && existingVariant != null &&
            existingVariant[PostVariants.slug] == slug &&
            existingVariant[PostVariants.status] != PostStatus.DRAFT.name
        if (!samePublicSlug) {
            require(slug.length <= 255 && slug.none { it.isWhitespace() || it in "/?#\\%" }) {
                "This URL needs a single slug without spaces, slashes, or URL escape characters."
            }
        }

        val candidates = (Posts innerJoin PostVariants).selectAll().where {
            (Posts.blogId eq blogId) and (PostVariants.slug eq slug) and
                (PostVariants.status inList listOf(PostStatus.PUBLISHED.name, PostStatus.SCHEDULED.name))
        }
        val taken = if (postId == null) candidates.any() else candidates.andWhere {
            (PostVariants.postId neq postId) or (PostVariants.languageCode neq language)
        }.any()
        require(!taken) { "This URL is already in use. Choose another slug." }
    }
}
