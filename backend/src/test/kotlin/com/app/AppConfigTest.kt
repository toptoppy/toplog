package com.app

import com.app.api.dto.AiStatusDto
import com.app.config.AppConfig
import com.app.service.AiService
import kotlinx.coroutines.runBlocking
import kotlin.test.assertEquals
import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertFailsWith

class AppConfigTest {
    @Test
    fun editorialGenerationDefaultsToDisabledUntilPilotApproval() {
        val config = AppConfig(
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
            aiModel = "fixture"
        )

        assertFalse(config.aiEditorialEnabled)
        assertFalse(AiStatusDto(configured = false, provider = "none", baseUrl = "", model = "").editorialEnabled)
        assertFalse(config.aiWritingStyleEnabled)
        assertFalse(AiStatusDto(configured = false, provider = "none", baseUrl = "", model = "").writingStyleEnabled)
    }

    @Test
    fun writingStyleGenerationRequiresItsSeparatePilotGate() {
        val config = AppConfig(
            dbUrl = "jdbc:h2:mem:app_config_style_gate_test",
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
            aiEditorialEnabled = true,
            aiWritingStyleEnabled = false
        )
        val service = AiService(config)

        val failure = assertFailsWith<IllegalArgumentException> {
            runBlocking {
                service.writingStyleOutput<String>(1L, "writing-profile", "instructions", "draft")
            }
        }

        assertEquals("AI writing-style tools are disabled for this blog.", failure.message)
        assertFalse(runBlocking { service.getStatus() }.writingStyleEnabled)
    }
}
