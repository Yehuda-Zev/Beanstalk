CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  balance_cents INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,            -- fund | charge | refund
  amount_cents INTEGER NOT NULL, -- signed: credit +, debit -
  cause TEXT NOT NULL,
  stripe_ref TEXT,
  book_id INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS books (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  story TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  pdf BLOB,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS page_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL REFERENCES books(id),
  page INTEGER NOT NULL,
  image BLOB,
  attempts INTEGER NOT NULL DEFAULT 0,
  chosen_attempt INTEGER,
  UNIQUE (book_id, page)
);
CREATE TABLE IF NOT EXISTS api_costs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL REFERENCES books(id),
  page INTEGER,
  call_type TEXT NOT NULL,       -- image | retry | analysis
  cost_micros INTEGER NOT NULL,  -- millionths of a dollar
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS character_sheets (
  key TEXT PRIMARY KEY,
  story TEXT NOT NULL,
  label TEXT NOT NULL,
  description TEXT NOT NULL,
  image BLOB,
  updated_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_tx_stripe ON transactions(kind, stripe_ref) WHERE stripe_ref IS NOT NULL;
CREATE TABLE IF NOT EXISTS backgrounds (
  story TEXT NOT NULL,
  page INTEGER NOT NULL,
  image BLOB,
  prompt TEXT,
  analysis TEXT,        -- JSON: boxes + per-zone safety
  model TEXT,
  updated_at TEXT,
  PRIMARY KEY (story, page)
);
CREATE TABLE IF NOT EXISTS child_sheets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  story TEXT NOT NULL,
  photo BLOB,
  sheet BLOB,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS print_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL REFERENCES books(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'placing',
  price_cents INTEGER NOT NULL,
  file_token TEXT NOT NULL,
  address TEXT NOT NULL,
  lulu_job_id TEXT,
  lulu_status TEXT,
  lulu_cost TEXT,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
