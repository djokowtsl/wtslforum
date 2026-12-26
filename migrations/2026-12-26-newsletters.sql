CREATE TABLE IF NOT EXISTS newsletters (
  id BIGSERIAL PRIMARY KEY,
  number INT NOT NULL,
  subject TEXT NOT NULL,
  excerpt TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  cover_url TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'published')),
  origin TEXT NOT NULL DEFAULT 'manual' CHECK (origin IN ('manual', 'ai', 'scheduled')),
  period_start DATE,
  period_end DATE,
  notes TEXT NOT NULL DEFAULT '',
  facts TEXT NOT NULL DEFAULT '',
  publish_on DATE,
  article_id BIGINT REFERENCES articles(id) ON DELETE SET NULL,
  schedule_key TEXT UNIQUE,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  approved_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS newsletters_status_publish_idx ON newsletters (status, publish_on);

-- One row. auto_day NULL means automatic drafts are off.
CREATE TABLE IF NOT EXISTS newsletter_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  auto_day SMALLINT CHECK (auto_day BETWEEN 1 AND 28),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO newsletter_settings (id, auto_day) VALUES (1, NULL) ON CONFLICT (id) DO NOTHING;
