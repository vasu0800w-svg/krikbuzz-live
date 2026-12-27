import crypto from "node:crypto";
import { db, nowIso, withTransaction } from "./db.js";
import { moderateText } from "./ai.js";

const windows = new Map();

export function checkRateLimit(userId) {
  const now = Date.now();
  const stamps = (windows.get(userId) || []).filter((ts) => now - ts < 10_000);
  if (stamps.length >= 5) {
    windows.set(userId, stamps);
    return false;
  }
  stamps.push(now);
  windows.set(userId, stamps);
  return true;
}

export function listChat(matchId, since = 0) {
  return db
    .prepare(
      `SELECT id, seq, user_id AS userId, name, text, created_at AS createdAt
       FROM chat_messages WHERE match_id = ? AND seq > ? ORDER BY seq ASC LIMIT 200`,
    )
    .all(matchId, since);
}

export async function postChat({ matchId, user, text }) {
  const clean = String(text || "").trim();
  if (!clean) {
    const error = new Error("Message text is required");
    error.status = 400;
    error.code = "EMPTY";
    throw error;
  }
  if (clean.length > 280) {
    const error = new Error("Message is too long");
    error.status = 400;
    error.code = "TOO_LONG";
    throw error;
  }
  if (!checkRateLimit(user.id)) {
    const error = new Error("Rate limit: 5 messages per 10 seconds");
    error.status = 429;
    error.code = "RATE_LIMIT";
    throw error;
  }
  const verdict = await moderateText(clean);
  if (!verdict.allowed) {
    const error = new Error("Message blocked by moderation");
    error.status = 422;
    error.code = "ABUSE";
    throw error;
  }

  return withTransaction(() => {
    const last = db.prepare("SELECT MAX(seq) AS seq FROM chat_messages WHERE match_id = ?").get(matchId);
    const seq = (last?.seq || 0) + 1;
    const message = {
      id: crypto.randomUUID(),
      matchId,
      seq,
      userId: user.id,
      name: user.name,
      text: clean,
      createdAt: nowIso(),
    };
    db.prepare(
      "INSERT INTO chat_messages (id, match_id, seq, user_id, name, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).run(message.id, matchId, seq, user.id, user.name, clean, message.createdAt);
    return message;
  });
}
