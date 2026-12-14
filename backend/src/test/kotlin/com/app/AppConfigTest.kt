package com.app

import com.app.api.dto.AiStatusDto
import com.app.config.AppConfig
import com.app.service.AiService
import kotlinx.coroutines.runBlocking
import kotlin.test.assertEquals
import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

class AppConfigTest {
    private fun config(
        aiEditorialEnabled: Boolean = false,
        aiEditorialBlogIds: Set<Long>? = null,
        aiWritingStyleEnabled: Boolean = false
    ) = AppConfig(
        dbUrl = "jdbc:h2:mem:app_config_test",
        dbUser = "sa",
        dbPass = "",
        dbPoolSize = 1,
        jwtSecret = "test-secret",
        jwtIssuer = "test",
        jwtAudience = "test",
        jwtRealm = "test",
        jwtExpirationMs = 1,
        uploadsDir = ".",
        baseDomain = "localhost",
        aiApiKey = null,
        aiBaseUrl = "https://provider.example",
        aiModel = "fixture",
        aiEditorialEnabled = aiEditorialEnabled,
        aiEditorialBlogIds = aiEditorialBlogIds,
        aiWritingStyleEnabled = aiWritingStyleEnabled
    )

    @Test
    fun editorialGenerationDefaultsToDisabledUntilPilotApproval() {
        val config = config()

        assertFalse(config.aiEditorialEnabled)
        assertFalse(AiStatusDto(configured = false, provider = "none", baseUrl = "", model = "").editorialEnabled)
        assertFalse(config.aiWritingStyleEnabled)
        assertFalse(AiStatusDto(configured = false, provider = "none", baseUrl = "", model = "").writingStyleEnabled)
    }

    @Test
    fun writingStyleGenerationRequiresItsSeparatePilotGate() {
        val config = config(aiEditorialEnabled = true, aiEditorialBlogIds = setOf(1L))
        val service = AiService(config)

        val failure = assertFailsWith<IllegalArgumentException> {
            runBlocking {
                service.writingStyleOutput<String>(1L, "writing-profile", "instructions", "draft")
            }
        }

        assertEquals("AI writing-style tools are disabled for this blog.", failure.message)
        assertFalse(runBlocking { service.getStatus() }.writingStyleEnabled)
    }

    @Test
    fun editorialAndWritingStyleGenerationRequireAnExplicitPilotBlogAllowlist() {
        val missingAllowlist = AiService(config(aiEditorialEnabled = true, aiWritingStyleEnabled = true))
        assertFalse(missingAllowlist.editorialEnabled(1L))
        assertFalse(missingAllowlist.editorialEnabled(null))
        assertFalse(missingAllowlist.writingStyleEnabled(1L))
        assertEquals(
            "AI editing tools are disabled for this blog.",
            assertFailsWith<IllegalArgumentException> {
                runBlocking { missingAllowlist.editorialOutput<String>(1L, "seo", "instructions", "draft") }
            }.message
        )
        assertEquals(
            "AI writing-style tools are disabled for this blog.",
            assertFailsWith<IllegalArgumentException> {
                runBlocking { missingAllowlist.writingStyleOutput<String>(1L, "profile", "instructions", "draft") }
            }.message
        )

        val emptyAllowlist = AiService(config(
            aiEditorialEnabled = true,
            aiEditorialBlogIds = emptySet(),
            aiWritingStyleEnabled = true
        ))
        assertFalse(emptyAllowlist.editorialEnabled(1L))
        assertFalse(emptyAllowlist.writingStyleEnabled(1L))

        val pilotAllowlist = AiService(config(
            aiEditorialEnabled = true,
            aiEditorialBlogIds = setOf(1L),
            aiWritingStyleEnabled = true
        ))
        assertTrue(pilotAllowlist.editorialEnabled(1L))
        assertTrue(pilotAllowlist.writingStyleEnabled(1L))
        assertFalse(pilotAllowlist.editorialEnabled(2L))
        assertFalse(pilotAllowlist.writingStyleEnabled(2L))
    }
}
