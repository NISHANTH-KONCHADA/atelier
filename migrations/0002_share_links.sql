ALTER TABLE resumes ADD COLUMN share_token TEXT;

CREATE UNIQUE INDEX resumes_by_share ON resumes (share_token) WHERE share_token IS NOT NULL;
