-- v1.4: administrator role, access statistics and community tables.
-- Password verifiers are never exposed by the admin API; only account metadata.

ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user';
ALTER TABLE users ADD COLUMN banned_at INTEGER;
ALTER TABLE users ADD COLUMN ban_reason TEXT;

-- If the owner already registered this username, promote it immediately.
UPDATE users SET role = 'admin' WHERE username_key = 'administrator';

-- One row per account per calendar day (Asia/Shanghai, UTC+8).
CREATE TABLE IF NOT EXISTS activity_days (
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  visit_count INTEGER NOT NULL DEFAULT 0,
  page_views INTEGER NOT NULL DEFAULT 0,
  seconds_active INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS activity_days_day_idx ON activity_days(day);

-- A visit is a period of activity separated by at least 30 minutes of inactivity.
CREATE TABLE IF NOT EXISTS activity_visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  seconds_active INTEGER NOT NULL DEFAULT 0,
  entry_path TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS activity_visits_user_idx ON activity_visits(user_id, day);
CREATE INDEX IF NOT EXISTS activity_visits_last_idx ON activity_visits(last_seen_at);

-- Site-wide page views and unique visitors (registered + anonymous).
CREATE TABLE IF NOT EXISTS site_daily (
  day TEXT PRIMARY KEY,
  page_views INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS site_visitors (
  day TEXT NOT NULL,
  visitor_key TEXT NOT NULL,
  user_id TEXT,
  PRIMARY KEY (day, visitor_key)
);

CREATE INDEX IF NOT EXISTS site_visitors_day_idx ON site_visitors(day);

-- Community: every post belongs to exactly one of two zones. Anonymous posts
-- still retain their real user_id server-side for moderation and ban checks,
-- but the public API does not reveal it. Admins can see the real author.
CREATE TABLE IF NOT EXISTS community_posts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  zone TEXT NOT NULL CHECK (zone IN ('anonymous', 'real')),
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER,
  deleted_at INTEGER,
  deleted_by TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS community_posts_created_idx ON community_posts(created_at DESC);
CREATE INDEX IF NOT EXISTS community_posts_user_idx ON community_posts(user_id);

CREATE TABLE IF NOT EXISTS community_comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  deleted_at INTEGER,
  deleted_by TEXT,
  FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS community_comments_post_idx ON community_comments(post_id, created_at);
CREATE INDEX IF NOT EXISTS community_comments_user_idx ON community_comments(user_id);
