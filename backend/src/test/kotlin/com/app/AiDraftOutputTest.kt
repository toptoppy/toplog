package com.app

import com.app.service.AiProviderException
import com.app.service.AiSeoResult
import com.app.service.AiTranslationResult
import com.app.service.validated
import com.app.service.validatedAgainst
import org.junit.jupiter.api.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class AiDraftOutputTest {
    private val english = article("Start here", "Read the guide", "Code example", "Test output", "Important")
    private val thai = article("เริ่มต้นที่นี่", "อ่านคู่มือ", "ตัวอย่างโค้ด", "ผลการทดสอบ", "ข้อสำคัญ")

    @Test
    fun `translation keeps rich article blocks in both directions`() {
        assertEquals(thai, translation(thai).validatedAgainst(english, null).contentHtml)
        assertEquals(english, translation(english).validatedAgainst(thai, null).contentHtml)
    }

    @Test
    fun `translation rejects changed URLs code block types missing prose and added elements`() {
        val invalidTranslations = listOf(
            thai.replace("/guide", "/other"),
            thai.replace("/images/result.png", "/images/other.png"),
            thai.replace("  x", " x"),
            thai.replace("data-callout=\"note\"", "data-callout=\"warning\""),
            thai.replace("ผลการทดสอบ", ""),
            "$thai<p>Extra paragraph</p>"
        )
        for (invalid in invalidTranslations) {
            assertFailsWith<AiProviderException> { translation(invalid).validatedAgainst(english, null) }
        }
    }

    @Test
    fun `reviewed translations can lose syntax decoration but preserve code text and explicit anchors`() {
        val withAnchor = english.replace("<h2>", """<h2 id="start">""")
        val source = withAnchor.replace(
            "<code class=\"language-kotlin\">val",
            "<code class=\"language-kotlin\" data-toplog-highlighted><span class=\"hljs-keyword\">val</span>"
        )
        val reviewed = thai.replace("<h2>", """<h2 id="start">""")
        assertEquals(reviewed, translation(reviewed).validatedAgainst(source, null).contentHtml)
        assertFailsWith<AiProviderException> {
            translation(reviewed.replace("""id="start"""", """id="changed"""")).validatedAgainst(source, null)
        }
        assertFailsWith<AiProviderException> {
            translation(reviewed.replace("  x", " x")).validatedAgainst(source, null)
        }
    }

    @Test
    fun `reviewed prose accepts TipTap table wrapper and default column markup`() {
        val source = """<p>Source paragraph</p><table><tbody><tr><td colspan="2"><p><a href="/table-source"><strong>Cell copy</strong></a></p></td></tr></tbody></table>"""
        val reviewed = """<p>Edited source paragraph</p><div class="tableWrapper"><table style="min-width: 50px;"><colgroup><col style="min-width: 25px;"><col style="min-width: 25px;"></colgroup><tbody><tr><td colspan="2"><p><a href="/table-source"><strong>Cell copy</strong></a></p></td></tr></tbody></table></div>"""

        val saved = translation(reviewed).validatedAgainst(source, null)

        // Applying an edited review keeps the exact TipTap output, including imported cell formatting and links.
        assertEquals(reviewed, saved.contentHtml)
        assertContains(saved.contentHtml, """<td colspan="2"><p><a href="/table-source"><strong>Cell copy</strong></a></p></td>""")
    }

    @Test
    fun `imported table cells with direct inline content are normalized for the editor`() {
        val source = """<table><tbody><tr><td><a href="/table-source"><strong>Source cell</strong></a></td></tr></tbody></table>"""
        val reviewed = """<table><tbody><tr><td><a href="/table-source"><strong>Translated cell</strong></a></td></tr></tbody></table>"""

        val saved = translation(reviewed).validatedAgainst(source, null)

        assertContains(
            saved.contentHtml,
            """<td><p><a href="/table-source"><strong>Translated cell</strong></a></p></td>"""
        )
    }

    @Test
    fun `review does not discard an intentional trailing empty paragraph from the source`() {
        val source = """<table><tbody><tr><td><p>Cell</p></td></tr></tbody></table><p></p>"""
        val reviewed = """<div class="tableWrapper"><table style="min-width: 25px;"><colgroup><col style="min-width: 25px;"></colgroup><tbody><tr><td><p>Cell</p></td></tr></tbody></table></div>"""

        assertFailsWith<AiProviderException> {
            translation(reviewed).validatedAgainst(source, null)
        }
    }

    @Test
    fun `table review still rejects changed table attributes and block structure`() {
        val source = """<table data-toplog-table="imported"><tbody><tr><td><p>Cell</p></td></tr></tbody></table>"""
        val changedAttribute = """<div class="tableWrapper"><table data-toplog-table="changed" style="min-width: 25px;"><colgroup><col style="min-width: 25px;"></colgroup><tbody><tr><td><p>Cell</p></td></tr></tbody></table></div>"""
        val changedStructure = """<div class="tableWrapper"><table data-toplog-table="imported" style="min-width: 25px;"><colgroup><col style="min-width: 25px;"></colgroup><tbody><tr><td><p>Cell</p></td><td><p>Extra</p></td></tr></tbody></table></div>"""
        val changedTableWidth = """<div class="tableWrapper"><table data-toplog-table="imported" style="min-width: 200px;"><colgroup><col style="min-width: 25px;"></colgroup><tbody><tr><td><p>Cell</p></td></tr></tbody></table></div>"""
        val changedColumnGroup = """<div class="tableWrapper"><table data-toplog-table="imported" style="min-width: 25px;"><colgroup data-purpose="meaningful"><col style="min-width: 25px;"></colgroup><tbody><tr><td><p>Cell</p></td></tr></tbody></table></div>"""
        val changedWrapperAttribute = """<div class="tableWrapper" data-purpose="meaningful"><table data-toplog-table="imported" style="min-width: 25px;"><colgroup><col style="min-width: 25px;"></colgroup><tbody><tr><td><p>Cell</p></td></tr></tbody></table></div>"""
        val changedWrapperClass = """<div class="tableWrapper meaningful"><table data-toplog-table="imported" style="min-width: 25px;"><colgroup><col style="min-width: 25px;"></colgroup><tbody><tr><td><p>Cell</p></td></tr></tbody></table></div>"""

        assertFailsWith<AiProviderException> {
            translation(changedAttribute).validatedAgainst(source, null)
        }
        assertFailsWith<AiProviderException> {
            translation(changedStructure).validatedAgainst(source, null)
        }
        assertFailsWith<AiProviderException> {
            translation(changedTableWidth).validatedAgainst(source, null)
        }
        assertFailsWith<AiProviderException> {
            translation(changedColumnGroup).validatedAgainst(source, null)
        }
        assertFailsWith<AiProviderException> {
            translation(changedWrapperAttribute).validatedAgainst(source, null)
        }
        assertFailsWith<AiProviderException> {
            translation(changedWrapperClass).validatedAgainst(source, null)
        }
    }

    @Test
    fun `translation rejects an invalid slug`() {
        assertFailsWith<AiProviderException> {
            translation(thai).copy(slug = "topic/another").validatedAgainst(english, null)
        }
    }

    @Test
    fun `translation preserves whether the source has a description`() {
        val result = translation(thai).copy(description = " บทนำ ")
        assertEquals("บทนำ", result.validatedAgainst(english, "Introduction").description)
        assertEquals(null, result.validatedAgainst(english, null).description)
        assertFailsWith<AiProviderException> { translation(thai).validatedAgainst(english, "Introduction") }
    }

    @Test
    fun `SEO validates shape lengths and duplicate labels`() {
        val seo = AiSeoResult(
            titles = listOf(" เริ่มต้นด้วย Kotlin ", "ตัวอย่างโค้ด Kotlin", "แนวทางทดสอบ Kotlin"),
            metaDescription = "ทดสอบโค้ด Kotlin ด้วยตัวอย่างจากบทความ",
            tags = listOf("Kotlin", "การทดสอบ")
        )
        assertEquals("เริ่มต้นด้วย Kotlin", seo.validated().titles.first())
        assertEquals(emptyList(), seo.copy(tags = emptyList()).validated().tags)

        val invalidSuggestions = listOf(
            seo.copy(titles = seo.titles.take(2)),
            seo.copy(titles = List(3) { "Title" }),
            seo.copy(metaDescription = "ก".repeat(160)),
            seo.copy(tags = listOf("Kotlin", " kotlin ")),
            seo.copy(tags = listOf("#Kotlin")),
            seo.copy(tags = List(6) { "Tag $it" })
        )
        for (invalid in invalidSuggestions) {
            assertFailsWith<AiProviderException> { invalid.validated() }
        }
    }

    private fun translation(html: String) = AiTranslationResult("Title", "article-title", contentHtml = html)

    private fun article(heading: String, link: String, caption: String, cell: String, callout: String) =
        """<h2>$heading</h2><p><a href="/guide">$link</a></p>""" +
            "<pre><code class=\"language-kotlin\">val x = 1\n  x</code></pre>" +
            """<figure><img src="/images/result.png"><figcaption>$caption</figcaption></figure>""" +
        """<table><tbody><tr><td><p>$cell</p></td></tr></tbody></table>""" +
            """<aside data-callout="note"><p>$callout</p></aside>"""
}
