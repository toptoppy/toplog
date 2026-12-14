package com.app.service

import org.jsoup.Jsoup
import org.jsoup.nodes.Element
import org.jsoup.nodes.Node
import org.jsoup.nodes.TextNode

private val translationSlug = Regex("[a-z0-9]+(?:-[a-z0-9]+)*")
private val verbatimElements = setOf("code", "pre", "script", "style", "template", "noscript")
private val tableCellBlockElements = setOf(
    "blockquote", "div", "figure", "h1", "h2", "h3", "h4", "h5", "h6",
    "hr", "ol", "p", "pre", "table", "ul"
)

internal fun AiTranslationResult.validatedAgainst(
    sourceHtml: String,
    sourceDescription: String?,
    sourceSubtitle: String? = null
): AiTranslationResult {
    val cleanTitle = title.trim()
    val cleanSlug = slug.trim()
    if (!validAiLabel(cleanTitle, 255) || cleanSlug.length > 255 || !translationSlug.matches(cleanSlug)) {
        throw AiProviderException("The AI translation returned an invalid title or slug. Try generating it again.")
    }
    val cleanDescription = description?.trim()
    if (!sourceDescription.isNullOrBlank() && cleanDescription.isNullOrBlank()) {
        throw AiProviderException("The AI translation omitted the description. Try generating it again.")
    }
    val cleanSubtitle = subtitle?.trim()
    if (!sourceSubtitle.isNullOrBlank() && cleanSubtitle.isNullOrBlank()) {
        throw AiProviderException("The AI translation omitted the display subtitle. Try generating it again.")
    }

    val source = parseArticle(sourceHtml)
    val translated = parseArticle(contentHtml)
    val sourceHasTrailingEmptyParagraph = source.children().lastOrNull()?.let(::isEmptyEditorParagraph) == true
    val normalizedSource = normalizeEditorMarkup(source)
    val normalizedTranslation = normalizeEditorMarkup(translated, stripTrailingEditorParagraph = !sourceHasTrailingEmptyParagraph)
    if (!preservesArticleStructure(normalizedSource, normalizedTranslation)) {
        throw AiProviderException("The AI translation changed the article structure, code, or attributes. Try generating it again.")
    }

    return copy(
        title = cleanTitle,
        slug = cleanSlug,
        subtitle = cleanSubtitle.takeUnless { sourceSubtitle.isNullOrBlank() },
        description = cleanDescription.takeUnless { sourceDescription.isNullOrBlank() },
        contentHtml = normalizeImportedTableCells(translated).html()
    )
}

private fun parseArticle(html: String): Element {
    val document = Jsoup.parseBodyFragment(html)
    document.outputSettings().prettyPrint(false)
    return document.body()
}

private fun withoutSyntaxHighlighting(article: Element): Element {
    val comparable = article.clone()
    for (code in comparable.select("pre > code[data-toplog-highlighted]")) {
        code.removeAttr("data-toplog-highlighted")
        for (span in code.select("span[class]")) {
            // The editor generates these spans only for display. Other attributes still have to match.
            if (span.attributes().all { it.key == "class" } && span.classNames().any { it.startsWith("hljs-") }) {
                span.unwrap()
            }
        }
    }
    return comparable
}

private fun normalizeEditorMarkup(article: Element, stripTrailingEditorParagraph: Boolean = false): Element {
    val comparable = normalizeImportedTableCells(withoutSyntaxHighlighting(article))
    for (wrapper in comparable.select("div.tableWrapper")) {
        val isDefaultEditorWrapper =
            wrapper.attributes().asList().all { it.key == "class" } && wrapper.attr("class") == "tableWrapper"
        if (isDefaultEditorWrapper && wrapper.childrenSize() == 1 && wrapper.child(0).tagName() == "table") {
            wrapper.unwrap()
        }
    }
    for (table in comparable.select("table")) {
        val columnGroup = table.children().firstOrNull { it.tagName() == "colgroup" }
        if (columnGroup != null) {
            val columns = columnGroup.children()
            val editorGeneratedColumns = columnGroup.attributes().none() && columns.isNotEmpty() && columns.all { column ->
                column.tagName() == "col" && column.hasAttr("style") &&
                    isDefaultTableMinWidth(column.attr("style")) &&
                    column.attributes().all { it.key == "style" }
            }
            if (editorGeneratedColumns) {
                if (table.hasAttr("style") && isDefaultTableMinWidth(table.attr("style"), columns.size)) {
                    table.removeAttr("style")
                }
                columnGroup.remove()
            }
        }
    }
    val trailingEditorParagraph = comparable.children().lastOrNull()
    if (stripTrailingEditorParagraph && trailingEditorParagraph?.let(::isEmptyEditorParagraph) == true) {
        trailingEditorParagraph.remove()
    }
    return comparable
}

private fun normalizeImportedTableCells(article: Element): Element {
    val normalized = article.clone()
    for (cell in normalized.select("th, td")) {
        val originalNodes = cell.childNodes().toList()
        cell.empty()
        var inlineNodes = mutableListOf<Node>()

        fun flushInlineNodes() {
            val hasContent = inlineNodes.any { it !is TextNode || it.text().isNotBlank() }
            if (hasContent) {
                val paragraph = Element("p", cell.baseUri())
                inlineNodes.forEach(paragraph::appendChild)
                cell.appendChild(paragraph)
            }
            inlineNodes = mutableListOf()
        }

        for (node in originalNodes) {
            if (node is Element && node.tagName() in tableCellBlockElements) {
                flushInlineNodes()
                cell.appendChild(node)
            } else {
                inlineNodes.add(node)
            }
        }
        flushInlineNodes()
    }
    return normalized
}

private fun isEmptyEditorParagraph(element: Element): Boolean =
    element.tagName() == "p" && element.attributes().isEmpty() &&
        element.childrenSize() == 0 && element.text().isBlank()

// TipTap sets each untouched column to 25px and the table width to their sum.
private fun isDefaultTableMinWidth(style: String, columnCount: Int = 1): Boolean =
    style.split(';').mapNotNull { declaration ->
        val separator = declaration.indexOf(':')
        if (separator <= 0) null else {
            declaration.substring(0, separator).trim().lowercase() to
                declaration.substring(separator + 1).trim().lowercase()
        }
    }.toMap() == mapOf("min-width" to "${25 * columnCount}px")

private fun preservesArticleStructure(source: Element, translated: Element): Boolean {
    val sourceElements = source.getAllElements()
    val translatedElements = translated.getAllElements()
    if (sourceElements.size != translatedElements.size) return false

    return sourceElements.indices.all { index ->
        val original = sourceElements[index]
        val candidate = translatedElements[index]
        original.tagName() == candidate.tagName() &&
            original.childrenSize() == candidate.childrenSize() &&
            original.attributes().associate { it.key to it.value } ==
            candidate.attributes().associate { it.key to it.value } &&
            original.ownText().isBlank() == candidate.ownText().isBlank() &&
            (original.tagName() !in verbatimElements || original.html() == candidate.html())
    }
}

internal fun AiSeoResult.validated(): AiSeoResult {
    val cleanTitles = titles.map(String::trim)
    val cleanDescription = metaDescription.trim()
    val cleanTags = tags.map(String::trim)
    if (cleanTitles.size != 3 || cleanTitles.any { !validAiLabel(it, 255) } ||
        cleanTitles.distinctBy { it.lowercase() }.size != 3 ||
        !validAiLabel(cleanDescription, 159) ||
        cleanTags.size > 5 || cleanTags.any { !validAiLabel(it, 100) || it.startsWith("#") } ||
        cleanTags.distinctBy { it.lowercase() }.size != cleanTags.size
    ) {
        throw AiProviderException("The AI provider returned invalid SEO suggestions. Try generating them again.")
    }
    return copy(titles = cleanTitles, metaDescription = cleanDescription, tags = cleanTags)
}

private fun validAiLabel(value: String, maxLength: Int): Boolean =
    value.isNotBlank() && value.codePointCount(0, value.length) <= maxLength && value.none(Char::isISOControl)
