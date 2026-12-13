package com.app.domain.model

object ReaderPaths {
    const val ATOM = "/feed.atom"
    const val RSS = "/rss.xml"
    const val SITEMAP = "/sitemap.xml"
    const val SEARCH = "/search"
    const val UNSUBSCRIBE = "/unsubscribe"

    private val reserved = setOf(ATOM, RSS, SITEMAP, SEARCH, UNSUBSCRIBE)

    fun isReservedSlug(slug: String): Boolean = "/$slug" in reserved || slug == "." || slug == ".."
}
