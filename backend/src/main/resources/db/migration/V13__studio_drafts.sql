ALTER TABLE posts ADD COLUMN studio_draft_key VARCHAR(36);
CREATE UNIQUE INDEX uq_posts_studio_draft_key ON posts (blog_id, studio_draft_key);

ALTER TABLE post_variants ADD COLUMN studio_draft TEXT;
