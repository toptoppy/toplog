package com.app.api.dto

import kotlinx.serialization.Serializable

@Serializable
data class TranslatePostAiRequest(
    val sourceLanguage: String = "en",
    val targetLanguage: String,
    val sourceVersion: StudioVersion? = null
)

@Serializable
data class TranslationPreviewDto(
    val sourceLanguage: String,
    val targetLanguage: String,
    val sourceVersion: StudioVersion,
    val title: String,
    val slug: String,
    val description: String? = null,
    val contentHtml: String,
    val subtitle: String? = null,
    val contentJson: String? = null
)

@Serializable
data class GenerateSeoAiRequest(
    val languageCode: String = "en",
    val title: String? = null,
    val contentHtml: String? = null
)

@Serializable
data class AiTagsResult(val tagIds: List<Long>, val newTags: List<String>)

@Serializable
data class SeoResponseDto(
    val titles: List<String>,
    val metaDescription: String,
    val tags: List<String>
)

@Serializable
data class AiStatusDto(
    val configured: Boolean,
    val provider: String,
    val baseUrl: String,
    val model: String,
    val isCustom: Boolean = false,
    val editorialEnabled: Boolean = false,
    val writingStyleEnabled: Boolean = false
)

@Serializable
data class TestAiRequest(
    val apiKey: String? = null,
    val baseUrl: String? = null,
    val model: String? = null
)

@Serializable
data class AiTestResponseDto(
    val success: Boolean,
    val provider: String,
    val model: String,
    val latencyMs: Long? = null,
    val message: String? = null,
    val error: String? = null
)
