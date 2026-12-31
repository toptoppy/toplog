-- Keep the sample post aligned with the current Kotlin 2.1 stack.
-- Only rewrite the original seed sentences so edited posts stay unchanged.
UPDATE post_variants
SET
    content_json = REPLACE(content_json, 'Built with Kotlin 2.0, Ktor 3.x, and PostgreSQL', 'Built with Kotlin 2.1, Ktor 3.x, and PostgreSQL'),
    content_html = REPLACE(content_html, 'Built with <strong>Kotlin 2.0</strong>, <strong>Ktor 3.x</strong>, and <strong>PostgreSQL</strong>', 'Built with <strong>Kotlin 2.1</strong>, <strong>Ktor 3.x</strong>, and <strong>PostgreSQL</strong>')
WHERE id = 1
  AND post_id = 1
  AND language_code = 'en'
  AND (
      content_json LIKE '%Built with Kotlin 2.0, Ktor 3.x, and PostgreSQL%'
      OR content_html LIKE '%Built with <strong>Kotlin 2.0</strong>, <strong>Ktor 3.x</strong>, and <strong>PostgreSQL</strong>%'
  );
