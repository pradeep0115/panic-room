-- Global Leaderboards & Cloud Sync Schema for PANIC ROOM
CREATE TABLE IF NOT EXISTS leaderboard_scores (
  board TEXT NOT NULL,
  guest_id TEXT NOT NULL,
  nickname TEXT NOT NULL,
  avatar INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  best_time REAL,
  rooms INTEGER NOT NULL DEFAULT 0,
  stars INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (board, guest_id)
);

CREATE INDEX IF NOT EXISTS idx_lb_board_score
  ON leaderboard_scores (board, score DESC, best_time ASC);

CREATE TABLE IF NOT EXISTS cloud_saves (
  sync_code TEXT PRIMARY KEY,
  save_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
