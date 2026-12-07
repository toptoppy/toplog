package com.app.service

import org.jsoup.Jsoup
import org.jsoup.nodes.Element
import java.text.BreakIterator
import java.text.Normalizer
import java.util.Locale
import kotlin.math.ceil

internal object PostContent {
    private const val excerptLimit = 180
    private const val headings = "h1, h2, h3, h4, h5, h6"
    private val htmlTags = Regex("<[^>]*>")
    private val whitespace = Regex("\\s+")
    private val titlePunctuation = Regex("[^\\p{L}\\p{M}\\p{N}]+")
    private val seriesTitle = Regex("^Part \\d+:\\s*(.+?)\\s+[—–]\\s+(.+)$", RegexOption.IGNORE_CASE)
    private val seriesIntro = Regex("^Part \\d+ of the series\\s", RegexOption.IGNORE_CASE)
    private val readingTimeLine = Regex(
        "^Reading Time:\\s*~?\\d+\\s+minutes?\\.?(?:\\s*\\|\\s*Focus:\\s*\\S.*)?$",
        RegexOption.IGNORE_CASE
    )

    // Keep the existing metric stable across public responses, the editor and revisions.
    fun wordCount(html: String): Int {
        val text = html.replace(htmlTags, " ").trim()
        return if (text.isBlank()) 0 else text.split(whitespace).size
    }

    fun readingTimeMinutes(words: Int): Int = ceil(words / 200.0).toInt().coerceAtLeast(1)

    fun effectiveExcerpt(title: String, description: String?, html: String, languageCode: String): String? =
        description?.takeUnless { it.isBlank() } ?: autoExcerpt(title, proseBody(html), languageCode)

    fun preview(title: String, description: String?, html: String, languageCode: String): ContentPreview {
        val body = proseBody(html)
        val manual = description?.takeUnless { it.isBlank() }
        val opening = body.select("$headings, p").firstOrNull { it.text().isNotBlank() }
        val duplicateOpening = opening != null && opening.tagName() != "p" && isDuplicateTitle(opening.text(), title)
        return ContentPreview(
            excerpt = manual ?: autoExcerpt(title, body, languageCode),
            hasTitleHeading = duplicateOpening || body.selectFirst("h1") != null
        )
    }

    private fun proseBody(html: String): Element = Jsoup.parseBodyFragment(html).body().apply {
        select("pre, script, style, template, noscript, [hidden], [aria-hidden=true]").remove()
    }

    private fun autoExcerpt(title: String, body: Element, languageCode: String): String? {
        val paragraph = body.select("p").asSequence()
            .map { it.text() }
            .firstOrNull { text ->
                text.isNotBlank() && !readingTimeLine.matches(text) &&
                    !seriesIntro.containsMatchIn(text) && !isDuplicateTitle(text, title)
            } ?: return null
        if (paragraph.length <= excerptLimit) return paragraph

        val boundaries = BreakIterator.getWordInstance(Locale.forLanguageTag(languageCode))
        boundaries.setText(paragraph)
        var start = boundaries.first()
        var end = boundaries.next()
        var lastWordEnd = 0
        while (end != BreakIterator.DONE && end < excerptLimit) {
            if (paragraph.substring(start, end).codePoints().anyMatch(Character::isLetterOrDigit)) {
                lastWordEnd = end
            }
            start = end
            end = boundaries.next()
        }
        return if (lastWordEnd > 0) paragraph.substring(0, lastWordEnd) + "…" else null
    }

    private fun isDuplicateTitle(heading: String, title: String): Boolean {
        val normalized = normalizeTitle(heading)
        if (normalized.isEmpty()) return false
        if (normalized == normalizeTitle(title)) return true
        val (topic, subtitle) = seriesTitle.matchEntire(title)?.destructured ?: return false
        return normalized == normalizeTitle("$topic $subtitle") || normalized == normalizeTitle("$subtitle $topic")
    }

    private fun normalizeTitle(text: String): String =
        Normalizer.normalize(text, Normalizer.Form.NFKC).lowercase().replace(titlePunctuation, " ").trim()
}

internal data class ContentPreview(val excerpt: String?, val hasTitleHeading: Boolean)
