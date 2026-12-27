import crypto from "node:crypto";
import { db, nowIso, withTransaction, cycleBalls, parseMatch, getMatch } from "./db.js";
import { BUCKETS, bucketForRuns, isOverComplete, overRuns } from "./scoring.js";

export function overHasStarted(matchId, cycle, innings, over) {
  const row = db
    .prepare("SELECT 1 AS ok FROM balls WHERE match_id = ? AND cycle = ? AND innings = ? AND over = ? LIMIT 1")
    .get(matchId, cycle, innings, over);
  return Boolean(row);
}

export function placePrediction({ user, matchId, innings, over, bucket }) {
  if (!BUCKETS.includes(bucket)) {
    const error = new Error("bucket must be 0-5, 6-10 or 11+");
    error.status = 400;
    error.code = "INVALID_BUCKET";
    throw error;
  }
  const inn = Number(innings);
  const ov = Number(over);
  if (!Number.isInteger(inn) || inn < 1 || !Number.isInteger(ov) || ov < 1 || ov > 20) {
    const error = new Error("innings and over must be valid integers");
    error.status = 400;
    error.code = "INVALID_OVER";
    throw error;
  }

  return withTransaction(() => {
    const match = parseMatch(getMatch(matchId));
    if (!match) {
      const error = new Error("Match not found");
      error.status = 404;
      throw error;
    }
    if (overHasStarted(matchId, match.cycle, inn, ov)) {
      const error = new Error("Predictions for this over are locked");
      error.status = 409;
      error.code = "LOCKED";
      throw error;
    }
    const existing = db
      .prepare(
        "SELECT id FROM predictions WHERE user_id = ? AND match_id = ? AND cycle = ? AND innings = ? AND over_no = ?",
      )
      .get(user.id, matchId, match.cycle, inn, ov);
    if (existing) {
      const error = new Error("One prediction per fan per over");
      error.status = 409;
      error.code = "DUPLICATE";
      throw error;
    }
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO predictions (id, user_id, match_id, cycle, innings, over_no, bucket, points, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    ).run(id, user.id, matchId, match.cycle, inn, ov, bucket, nowIso());
    return { id, innings: inn, over: ov, bucket, cycle: match.cycle };
  });
}

export function scoreOpenPredictions(matchId, cycle, innings, over, balls) {
  const list = balls || cycleBalls(matchId, cycle);
  const complete = isOverComplete(list, innings, over);
  const inningsBalls = list.filter((ball) => ball.innings === innings);
  const last = inningsBalls[inningsBalls.length - 1];
  const inningsOver = last && (last.score.wickets >= 10 || last.score.legalBalls >= 120);
  if (!complete && !inningsOver) return;
  const runs = overRuns(list, innings, over);
  const actual = bucketForRuns(runs);
  const rows = db
    .prepare(
      "SELECT id, bucket FROM predictions WHERE match_id = ? AND cycle = ? AND innings = ? AND over_no = ? AND points IS NULL",
    )
    .all(matchId, cycle, innings, over);
  const update = db.prepare("UPDATE predictions SET points = ? WHERE id = ?");
  for (const row of rows) {
    const points = row.bucket === actual ? 10 : Math.abs(BUCKETS.indexOf(row.bucket) - BUCKETS.indexOf(actual)) === 1 ? 3 : 0;
    update.run(points, row.id);
  }
}

export function leaderboard(matchId) {
  const match = parseMatch(getMatch(matchId));
  if (!match) return null;
  const rows = db
    .prepare(
      `SELECT u.id AS userId, u.name AS name,
              COALESCE(SUM(p.points), 0) AS points,
              COUNT(p.id) AS predictions,
              SUM(CASE WHEN p.points = 10 THEN 1 ELSE 0 END) AS correct
       FROM predictions p
       JOIN users u ON u.id = p.user_id
       WHERE p.match_id = ? AND p.cycle = ? AND p.points IS NOT NULL
       GROUP BY u.id, u.name
       ORDER BY points DESC, correct DESC, u.name ASC`,
    )
    .all(matchId, match.cycle);
  return {
    cycle: match.cycle,
    leaderboard: rows.map((row, index) => ({
      rank: index + 1,
      userId: row.userId,
      name: row.name,
      points: row.points,
      predictions: row.predictions,
      correct: row.correct,
    })),
  };
}

export function myPredictions(userId, matchId) {
  const match = parseMatch(getMatch(matchId));
  if (!match) return [];
  return db
    .prepare(
      `SELECT id, innings, over_no AS over, bucket, points, cycle
       FROM predictions WHERE user_id = ? AND match_id = ? AND cycle = ?
       ORDER BY innings, over_no`,
    )
    .all(userId, matchId, match.cycle);
}

export function nextOpenOver(match) {
  const state = match.state;
  if (state.result) return null;
  const started = overHasStarted(match.id, match.cycle, state.innings, state.currentOver);
  if (!started) return { innings: state.innings, over: state.currentOver, locked: false };
  if (state.currentOver >= 20) return { innings: state.innings, over: state.currentOver, locked: true };
  return { innings: state.innings, over: state.currentOver + 1, locked: false };
}
