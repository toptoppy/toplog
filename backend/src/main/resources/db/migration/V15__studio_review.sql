ALTER TABLE posts ADD COLUMN created_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE post_revisions ADD COLUMN studio_content TEXT;
