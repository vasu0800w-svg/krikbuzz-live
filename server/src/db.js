import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "../../data");
const dbPath = process.env.DB_PATH || path.join(dataDir, "krikbuzz.db");

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new DatabaseSync(dbPath);
db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA foreign_keys = ON");
db.exec("PRAGMA busy_timeout = 5000");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('fan', 'admin')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  team_a TEXT NOT NULL,
  team_b TEXT NOT NULL,
  status TEXT NOT NULL,
  cycle INTEGER NOT NULL DEFAULT 1,
  last_seq INTEGER NOT NULL DEFAULT 0,
  paused INTEGER NOT NULL DEFAULT 0,
  state_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS balls (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  cycle INTEGER NOT NULL,
  innings INTEGER NOT NULL,
  over INTEGER NOT NULL,
  ball_in_over INTEGER NOT NULL,
  batter TEXT NOT NULL,
  bowler TEXT NOT NULL,
  runs INTEGER NOT NULL,
  bat_runs INTEGER NOT NULL,
  extras INTEGER NOT NULL,
  extra_type TEXT,
  legal INTEGER NOT NULL,
  wicket INTEGER NOT NULL,
  wicket_type TEXT,
  commentary TEXT,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (match_id, seq)
);

CREATE TABLE IF NOT EXISTS predictions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  match_id TEXT NOT NULL,
  cycle INTEGER NOT NULL,
  innings INTEGER NOT NULL,
  over_no INTEGER NOT NULL,
  bucket TEXT NOT NULL,
  points INTEGER,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, match_id, cycle, innings, over_no)
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (match_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls (match_id, seq);
CREATE INDEX IF NOT EXISTS idx_balls_cycle ON balls (match_id, cycle, innings, over);
CREATE INDEX IF NOT EXISTS idx_predictions_board ON predictions (match_id, cycle);
CREATE INDEX IF NOT EXISTS idx_chat_match_seq ON chat_messages (match_id, seq);
`);

export function nowIso() {
  return new Date().toISOString();
}

export function withTransaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function getMatch(id) {
  return db.prepare("SELECT * FROM matches WHERE id = ?").get(id);
}

export function parseMatch(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    teamA: row.team_a,
    teamB: row.team_b,
    status: row.status,
    cycle: row.cycle,
    lastSeq: row.last_seq,
    paused: Boolean(row.paused),
    state: JSON.parse(row.state_json),
    updatedAt: row.updated_at,
  };
}

export function ballsAfter(matchId, since, cycle = null) {
  if (cycle == null) {
    return db
      .prepare("SELECT payload_json FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC")
      .all(matchId, since)
      .map((row) => JSON.parse(row.payload_json));
  }
  return db
    .prepare("SELECT payload_json FROM balls WHERE match_id = ? AND cycle = ? AND seq > ? ORDER BY seq ASC")
    .all(matchId, cycle, since)
    .map((row) => JSON.parse(row.payload_json));
}

export function cycleStartSeq(matchId, cycle) {
  const row = db.prepare("SELECT MIN(seq) AS seq FROM balls WHERE match_id = ? AND cycle = ?").get(matchId, cycle);
  return row?.seq ?? null;
}

export function cycleBalls(matchId, cycle) {
  return db
    .prepare("SELECT payload_json FROM balls WHERE match_id = ? AND cycle = ? ORDER BY seq ASC")
    .all(matchId, cycle)
    .map((row) => JSON.parse(row.payload_json));
}

export function updateBallCommentary(matchId, seq, commentary) {
  const row = db.prepare("SELECT payload_json FROM balls WHERE match_id = ? AND seq = ?").get(matchId, seq);
  if (!row) return null;
  const payload = JSON.parse(row.payload_json);
  payload.commentary = commentary;
  db.prepare("UPDATE balls SET commentary = ?, payload_json = ? WHERE match_id = ? AND seq = ?").run(
    commentary,
    JSON.stringify(payload),
    matchId,
    seq,
  );
  return payload;
}
