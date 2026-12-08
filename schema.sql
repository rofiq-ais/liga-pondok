-- 1. TABEL PONDOK (TENANT)
CREATE TABLE IF NOT EXISTS pondoks (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  subtitle TEXT DEFAULT '',
  points_win INTEGER NOT NULL DEFAULT 3,
  points_draw INTEGER NOT NULL DEFAULT 1,
  points_loss INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. TABEL USERS (ADMIN PONDOK & SUPERADMIN)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  pondok_id TEXT REFERENCES pondoks(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin_pondok',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. TABEL TEAMS (TIM / GRUP PER PONDOK)
CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  pondok_id TEXT NOT NULL REFERENCES pondoks(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT 'bg-emerald-600',
  logo_text TEXT NOT NULL,
  members TEXT DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- 4. TABEL EDITIONS (INFO EDISI PER PONDOK)
CREATE TABLE IF NOT EXISTS editions (
  pondok_id TEXT NOT NULL REFERENCES pondoks(id) ON DELETE CASCADE,
  round INTEGER NOT NULL,
  title TEXT NOT NULL,
  date_label TEXT DEFAULT '',
  PRIMARY KEY (pondok_id, round)
);

-- 5. TABEL MATCHES (JADWAL & SKOR PER PONDOK)
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  pondok_id TEXT NOT NULL REFERENCES pondoks(id) ON DELETE CASCADE,
  round INTEGER NOT NULL,
  home_team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  away_team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  match_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'upcoming',
  home_score INTEGER NOT NULL DEFAULT 0,
  away_score INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 6. TABEL MATCH_GOALS (PENCETAK GOL)
CREATE TABLE IF NOT EXISTS match_goals (
  id TEXT PRIMARY KEY,
  pondok_id TEXT NOT NULL REFERENCES pondoks(id) ON DELETE CASCADE,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  player_name TEXT NOT NULL
);

-- INDEXES UNTUK PERFORMA QUERY
CREATE INDEX IF NOT EXISTS idx_teams_pondok ON teams(pondok_id);
CREATE INDEX IF NOT EXISTS idx_matches_pondok_round ON matches(pondok_id, round);
CREATE INDEX IF NOT EXISTS idx_goals_pondok_match ON match_goals(pondok_id, match_id);
