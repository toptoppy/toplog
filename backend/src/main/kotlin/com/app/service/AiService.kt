package com.app.service

import com.app.api.dto.AiStatusDto
import com.app.api.dto.AiTestResponseDto
import com.app.config.AppConfig
import com.app.domain.model.Blogs
import com.app.infrastructure.database.DatabaseFactory.dbQuery
import io.ktor.client.*
import io.ktor.client.engine.cio.*
import io.ktor.client.plugins.contentnegotiation.*
import io.ktor.client.plugins.*
import io.ktor.client.request.*
import io.ktor.client.statement.*
import io.ktor.http.*
import io.ktor.serialization.kotlinx.json.*
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.*
import org.jetbrains.exposed.sql.selectAll
import java.net.URI

@Serializable
data class AiTranslationResult(
    val title: String,
    val slug: String,
    val description: String?,
    val contentHtml: String
)

@Serializable
data class AiSeoResult(
    val titles: List<String>,
    val metaDescription: String,
    val tags: List<String>
)

class AiService(private val config: AppConfig) {

    private val jsonParser = Json {
        ignoreUnknownKeys = true
        isLenient = true
    }

    private val httpClient = HttpClient(CIO) {
        followRedirects = false
        install(HttpTimeout) {
            requestTimeoutMillis = 90_000
        }
        install(ContentNegotiation) {
            json(jsonParser)
        }
    }

    suspend fun resolveConfig(blogId: Long?): Triple<String?, String, String> {
        if (blogId != null) {
            val blogRow = dbQuery {
                Blogs.selectAll().where { Blogs.id eq blogId }.firstOrNull()
            }
            if (blogRow != null) {
                val customKey = blogRow[Blogs.aiApiKey]?.takeIf { it.isNotBlank() }
                if (customKey != null) {
                    val customUrl = blogRow[Blogs.aiBaseUrl]?.takeIf { it.isNotBlank() } ?: LEGACY_BLOG_AI_BASE_URL
                    val customModel = blogRow[Blogs.aiModel]?.takeIf { it.isNotBlank() } ?: "google/gemini-2.0-flash-001"
                    return Triple(customKey, customUrl, customModel)
                }
            }
        }
        return Triple(config.aiApiKey, config.aiBaseUrl, config.aiModel)
    }

    suspend fun getStatus(blogId: Long? = null): AiStatusDto {
        val (apiKey, baseUrl, model) = resolveConfig(blogId)
        val isConfigured = !apiKey.isNullOrBlank()
        val provider = providerName(baseUrl)
        val isCustom = blogId != null && dbQuery {
            Blogs.selectAll().where { Blogs.id eq blogId }.firstOrNull()?.get(Blogs.aiApiKey)?.isNotBlank() == true
        }
        return AiStatusDto(
            configured = isConfigured,
            provider = provider,
            baseUrl = baseUrl,
            model = model,
            isCustom = isCustom
        )
    }

    suspend fun testConnection(
        blogId: Long? = null,
        overrideKey: String? = null,
        overrideBaseUrl: String? = null,
        overrideModel: String? = null
    ): AiTestResponseDto {
        val (defaultKey, defaultUrl, defaultModel) = resolveConfig(blogId)
        val explicitKey = overrideKey?.trim()?.takeIf { it.isNotEmpty() && !it.contains("••••") }
        val baseUrl = overrideBaseUrl?.trim()?.takeIf { it.isNotEmpty() } ?: defaultUrl
        val model = overrideModel?.trim()?.takeIf { it.isNotEmpty() } ?: defaultModel
        if (explicitKey == null && baseUrl.trimEnd('/') != defaultUrl.trimEnd('/')) {
            throw AiProviderException("Enter an API key for this endpoint")
        }
        val apiKey = explicitKey ?: defaultKey

        if (apiKey.isNullOrBlank()) {
            throw AiProviderException("No API key is configured. Enter your provider’s API key")
        }

        val provider = providerName(baseUrl)

        val startTime = System.currentTimeMillis()
        callChatCompletion(
            systemPrompt = "You are an AI assistant. Reply with only 'CONNECTED'.",
            userPrompt = "Test connection",
            apiKey = apiKey,
            baseUrl = baseUrl,
            model = model
        )
        val latencyMs = System.currentTimeMillis() - startTime
        return AiTestResponseDto(
            success = true,
            provider = provider,
            model = model,
            latencyMs = latencyMs,
            message = "Connection test passed"
        )
    }

    suspend fun translate(
        sourceTitle: String,
        sourceDescription: String?,
        sourceContentHtml: String,
        targetLang: String,
        blogId: Long? = null
    ): AiTranslationResult {
        val target = targetLang.trim().lowercase()
        require(config.supportedLanguages.contains(target)) {
            "Target language '$target' is not supported. Supported languages: ${config.supportedLanguages.joinToString(", ")}"
        }
        val (apiKey, baseUrl, model) = resolveConfig(blogId)
        if (apiKey.isNullOrBlank()) {
            throw IllegalArgumentException("AI service is not configured. Please set an API key in Blog Settings or environment.")
        }

        val systemPrompt = """
            You are a professional blog translator and localization expert.
            Translate the following blog post title, meta description, and HTML content into the target language: '$targetLang'.
            CRITICAL RULES:
            1. Maintain ALL HTML tags (<p>, <h2>, <strong>, <code>, <pre>, <blockquote>, <a>, <img>, etc.) exactly as they are.
            2. Do not alter URLs in links or images.
            3. Generate a clean, localized, URL-friendly slug (lowercase, letters, numbers, hyphens).
            4. Output ONLY a valid JSON object with the following schema:
            {
               "title": "Translated Title",
               "slug": "translated-slug",
               "description": "Translated Meta Description",
               "contentHtml": "Translated HTML content"
            }
        """.trimIndent()

        val userPrompt = """
            Source Title: $sourceTitle
            Source Description: ${sourceDescription ?: ""}
            Source HTML:
            $sourceContentHtml
        """.trimIndent()

        val responseText = callChatCompletion(systemPrompt, userPrompt, apiKey, baseUrl, model)
        val cleanJson = extractJson(responseText)

        return jsonParser.decodeFromString<AiTranslationResult>(cleanJson)
    }

    suspend fun generateSeo(
        title: String,
        contentHtml: String,
        lang: String,
        blogId: Long? = null
    ): AiSeoResult {
        val (apiKey, baseUrl, model) = resolveConfig(blogId)
        if (apiKey.isNullOrBlank()) {
            throw IllegalArgumentException("AI service is not configured. Please set an API key in Blog Settings or environment.")
        }

        val systemPrompt = """
            You are an expert SEO copywriter.
            Analyze the blog post content in language '$lang'.
            Generate:
            1. Three (3) high-CTR, compelling SEO title alternatives.
            2. A compelling, concise meta description strictly under 160 characters.
            3. Up to 5 relevant category/tag names.
            Output ONLY a valid JSON object with this schema:
            {
               "titles": ["Title 1", "Title 2", "Title 3"],
               "metaDescription": "Concise meta description under 160 chars",
               "tags": ["Tag1", "Tag2", "Tag3"]
            }
        """.trimIndent()

        val userPrompt = """
            Current Title: $title
            Content HTML:
            $contentHtml
        """.trimIndent()

        val responseText = callChatCompletion(systemPrompt, userPrompt, apiKey, baseUrl, model)
        val cleanJson = extractJson(responseText)

        return jsonParser.decodeFromString<AiSeoResult>(cleanJson)
    }

    private suspend fun callChatCompletion(
        systemPrompt: String,
        userPrompt: String,
        apiKey: String,
        baseUrl: String,
        model: String
    ): String {
        val requestBody = buildJsonObject {
            put("model", model)
            putJsonArray("messages") {
                addJsonObject {
                    put("role", "system")
                    put("content", systemPrompt)
                }
                addJsonObject {
                    put("role", "user")
                    put("content", userPrompt)
                }
            }
        }

        val endpoint = "${baseUrl.trimEnd('/')}/chat/completions"
        val response = httpClient.post(endpoint) {
            header(HttpHeaders.Authorization, "Bearer $apiKey")
            contentType(ContentType.Application.Json)
            if (providerName(baseUrl) == "OpenRouter") {
                header("HTTP-Referer", "https://${config.baseDomain}")
                header("X-Title", "TopLog")
            }
            setBody(requestBody)
        }

        if (!response.status.isSuccess()) {
            val problem = when (response.status.value) {
                400, 422 -> "The provider rejected the request. Check the model ID and Chat Completions support"
                401, 403 -> "The provider rejected the API key or denied model access"
                404 -> "Check the API base URL and model ID"
                429 -> "The provider rate limit or quota was reached"
                else -> "The provider did not return a successful response"
            }
            throw AiProviderException("$problem (${response.status.value})")
        }

        val responseBody = response.bodyAsText()
        val content = runCatching {
            val responseJson = jsonParser.parseToJsonElement(responseBody).jsonObject
            responseJson["choices"]?.jsonArray?.firstOrNull()?.jsonObject
                ?.get("message")?.jsonObject
                ?.get("content")?.jsonPrimitive?.takeIf { it.isString }?.content
        }.getOrNull()
        return content?.takeIf { it.isNotBlank() }
            ?: throw AiProviderException("The provider did not return a Chat Completions text response")
    }

    private fun providerName(baseUrl: String): String = when (runCatching { URI(baseUrl).host }.getOrNull()?.lowercase()) {
        "openrouter.ai" -> "OpenRouter"
        "api.openai.com" -> "OpenAI"
        "api.groq.com" -> "Groq"
        "api.deepseek.com" -> "DeepSeek"
        "generativelanguage.googleapis.com" -> "Gemini"
        else -> "Custom provider"
    }

    private fun extractJson(raw: String): String {
        val trimmed = raw.trim()
        if (trimmed.startsWith("{") && trimmed.endsWith("}")) return trimmed

        val fencedRegex = Regex("```(?:json)?\\s*([\\s\\S]*?)\\s*```")
        val match = fencedRegex.find(trimmed)
        if (match != null) {
            return match.groupValues[1].trim()
        }

        val firstBrace = trimmed.indexOf('{')
        val lastBrace = trimmed.lastIndexOf('}')
        if (firstBrace != -1 && lastBrace != -1 && lastBrace > firstBrace) {
            return trimmed.substring(firstBrace, lastBrace + 1)
        }

        return trimmed
    }
}

internal const val LEGACY_BLOG_AI_BASE_URL = "https://openrouter.ai/api/v1"

internal class AiProviderException(message: String) : IllegalStateException(message)
