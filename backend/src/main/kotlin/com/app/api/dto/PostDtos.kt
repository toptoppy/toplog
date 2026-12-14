package com.app.api.dto

import com.app.domain.model.PostStatus
import kotlinx.serialization.Serializable

@Serializable
data class CreatePostRequest(
    val title: String,
    val slug: String,
    val languageCode: String = "en",
    val description: String? = null,
    val contentJson: String = "{}",
    val contentHtml: String = "",
    val isFeatured: Boolean = false,
    val isPage: Boolean = false,
    val featuredImageUrl: String? = null,
    val tagIds: List<Long> = emptyList(),
    val status: PostStatus = PostStatus.DRAFT,
    val scheduledAt: String? = null,
    val publishedAt: String? = null,
    val seriesSlug: String? = null,
    val seriesTitle: String? = null,
    val seriesOrder: Int? = null,
    val studioDraftKey: String? = null,
    val subtitle: String? = null
)

@Serializable
data class UpdatePostRequest(
    val isFeatured: Boolean? = null,
    val isPage: Boolean? = null,
    val featuredImageUrl: String? = null,
    val canonicalUrl: String? = null,
    val tagIds: List<Long>? = null,
    val seriesSlug: String? = null,
    val seriesTitle: String? = null,
    val seriesOrder: Int? = null
)

@Serializable
data class UpdateVariantRequest(
    val title: String,
    val slug: String,
    val description: String? = null,
    val contentJson: String? = null,
    val contentHtml: String? = null,
    val status: PostStatus? = null,
    val scheduledAt: String? = null,
    val publishedAt: String? = null,
    val studioVersion: StudioVersion? = null,
    val postSettings: UpdatePostRequest? = null,
    val postSettingsVersion: String? = null,
    val studioAutosave: Boolean = false,
    val subtitle: String? = null
)

@Serializable
data class StudioVersion(val updatedAt: String, val draftRevision: String? = null)

@Serializable
data class StudioDraftContent(
    val title: String,
    val slug: String,
    val description: String,
    val contentJson: String,
    val contentHtml: String,
    val postSettings: UpdatePostRequest? = null,
    val scheduledAt: String? = null,
    val publishedAt: String? = null,
    val postSettingsVersion: String? = null,
    val subtitle: String? = null
)

@Serializable
data class ScheduledPostSettingsSnapshot(
    val settings: UpdatePostRequest?,
    val version: String
)

@Serializable
data class StudioDraftRequest(val version: StudioVersion, val content: StudioDraftContent)

@Serializable
data class StudioDraftDto(val revision: String, val savedAt: String, val content: StudioDraftContent)

@Serializable
data class PostVariantDto(
    val id: Long,
    val postId: Long,
    val languageCode: String,
    val slug: String,
    val title: String,
    val description: String?,
    val contentJson: String,
    val contentHtml: String,
    val status: PostStatus,
    val publishedAt: String?,
    val scheduledAt: String? = null,
    val updatedAt: String,
    val readingTimeMinutes: Int = 1,
    val wordCount: Int = 0,
    val studioDraft: StudioDraftDto? = null,
    val postSettingsVersion: String? = null,
    val requiresScheduleReview: Boolean = false,
    val subtitle: String? = null
)

@Serializable
data class PostDto(
    val id: Long,
    val blogId: Long,
    val isFeatured: Boolean,
    val isPage: Boolean,
    val featuredImageUrl: String?,
    val canonicalUrl: String?,
    val createdAt: String,
    val updatedAt: String,
    val variants: List<PostVariantDto> = emptyList(),
    val tags: List<TagDto> = emptyList(),
    val seriesSlug: String? = null,
    val seriesTitle: String? = null,
    val seriesOrder: Int? = null,
    val createdByUserId: Long? = null
)

@Serializable
data class PostVariantSummaryDto(
    val id: Long,
    val postId: Long,
    val languageCode: String,
    val slug: String,
    val title: String,
    val status: PostStatus,
    val publishedAt: String? = null,
    val scheduledAt: String? = null,
    val wordCount: Int = 0
)

@Serializable
data class PostListItemDto(
    val id: Long,
    val blogId: Long,
    val isFeatured: Boolean,
    val isPage: Boolean,
    val featuredImageUrl: String?,
    val createdAt: String,
    val variant: PostVariantDto?,
    val variants: List<PostVariantSummaryDto> = emptyList(),
    val tags: List<TagDto> = emptyList()
)

@Serializable
data class SchedulerRunResponse(
    val publishedCount: Int,
    val message: String
)

@Serializable
data class PublicPostListItemDto(
    val id: Long,
    val slug: String,
    val title: String,
    val description: String?,
    val isFeatured: Boolean,
    val isPage: Boolean,
    val featuredImageUrl: String?,
    val publishedAt: String?,
    val publishedAtFormatted: String?,
    val readingTimeMinutes: Int,
    val tags: List<TagDto> = emptyList(),
    val languageCode: String,
    val series: PostSeriesDto? = null
)

@Serializable
data class PostSeriesDto(val slug: String, val title: String, val order: Int?)

@Serializable
data class PublicSeriesDto(val slug: String, val title: String, val posts: List<PublicPostListItemDto>)

@Serializable
data class PostAlternateLanguageDto(
    val languageCode: String,
    val slug: String,
    val title: String
)

@Serializable
data class PublicPostDetailDto(
    val id: Long,
    val slug: String,
    val title: String,
    val description: String?,
    val contentHtml: String,
    val contentJson: String,
    val isFeatured: Boolean,
    val isPage: Boolean,
    val featuredImageUrl: String?,
    val canonicalUrl: String?,
    val publishedAt: String?,
    val publishedAtFormatted: String?,
    val readingTimeMinutes: Int,
    val wordCount: Int,
    val tags: List<TagDto> = emptyList(),
    val languageCode: String,
    val relatedPosts: List<PublicPostListItemDto> = emptyList(),
    val alternateLanguages: List<PostAlternateLanguageDto> = emptyList(),
    val modifiedAt: String? = null,
    val series: PostSeriesDto? = null
)

@Serializable
data class PublicPostsResponseDto(
    val total: Int,
    val posts: List<PublicPostListItemDto>
)

@Serializable
data class PostContentPreviewRequest(
    val title: String,
    val description: String? = null,
    val contentHtml: String,
    val languageCode: String
)

@Serializable
data class PostContentPreviewDto(
    val excerpt: String?,
    val hasTitleHeading: Boolean
)

@Serializable
data class PostRenderPreviewRequest(
    val postId: Long? = null,
    val title: String,
    val slug: String,
    val description: String? = null,
    val contentHtml: String,
    val languageCode: String,
    val isFeatured: Boolean = false,
    val isPage: Boolean = false,
    val featuredImageUrl: String? = null,
    val canonicalUrl: String? = null,
    val publishedAt: String? = null,
    val tagIds: List<Long> = emptyList(),
    val subtitle: String? = null
)

@Serializable
data class PostRenderPreviewDto(val html: String)
