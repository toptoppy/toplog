ALTER TABLE posts ADD COLUMN series_slug VARCHAR(255);
ALTER TABLE posts ADD COLUMN series_title VARCHAR(255);
ALTER TABLE posts ADD COLUMN series_order INTEGER;

CREATE INDEX idx_posts_blog_series_order ON posts (blog_id, series_slug, series_order);
