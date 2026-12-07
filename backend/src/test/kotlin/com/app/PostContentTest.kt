package com.app

import com.app.service.PostContent
import org.junit.jupiter.api.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

class PostContentTest {
    @Test
    fun `excerpts fit the limit without cutting English or Thai words`() {
        val english = assertNotNull(PostContent.effectiveExcerpt("Title", null, "<p>${"contract ".repeat(40)}</p>", "en"))
        val thai = assertNotNull(PostContent.effectiveExcerpt("เรื่อง", null, "<p>${"ภาษาไทย".repeat(40)}</p>", "th"))
        assertTrue(english.length <= 180 && english.endsWith("contract…"))
        assertTrue(thai.length <= 180 && (thai.endsWith("ไทย…") || thai.endsWith("ภาษา…")))
    }

    @Test
    fun `preview flags a first heading duplicating the title or an h1 in the body`() {
        val title = "Build & verify"
        assertTrue(PostContent.preview(title, null, "<div><h2>Build &amp; verify</h2></div>", "en").hasTitleHeading)
        assertTrue(PostContent.preview(title, null, "<p>Opening.</p><h1>Unrelated headline</h1>", "en").hasTitleHeading)
        val normal = PostContent.preview(title, null, "<p>Opening.</p><h2>Build &amp; verify</h2>", "en")
        assertFalse(normal.hasTitleHeading)
        assertEquals("Opening.", normal.excerpt)
    }
}
