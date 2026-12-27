import { ballsAfter, cycleBalls, getMatch, parseMatch, db } from "./db.js";
import { currentScoreboard, scoreFromBalls } from "./scoring.js";
import { nextOpenOver } from "./predictions.js";

export function listMatches() {
  const rows = db.prepare("SELECT * FROM matches ORDER BY id").all();
  return rows.map((row) => serializeMatch(parseMatch(row)));
}

export function serializeMatch(match) {
  const balls = cycleBalls(match.id, match.cycle);
  const innings = scoreFromBalls(balls, [match.teamA, match.teamB]);
  const score = currentScoreboard(innings, match);
  return {
    id: match.id,
    title: match.title,
    teams: [match.teamA, match.teamB],
    status: match.status,
    cycle: match.cycle,
    lastSeq: match.lastSeq,
    paused: match.paused,
    result: match.state.result,
    score,
    nextOver: nextOpenOver(match),
    innings,
    simulated: match.id === "demo",
  };
}

export function getMatchDetail(id) {
  const match = parseMatch(getMatch(id));
  if (!match) return null;
  return serializeMatch(match);
}

export function getBalls(id, since, cycle = null) {
  const match = getMatch(id);
  if (!match) return null;
  return ballsAfter(id, since, cycle);
}

export function parseSince(value) {
  if (value == null || value === "") return 0;
  if (!/^\d+$/.test(String(value))) return null;
  const num = Number(value);
  if (!Number.isSafeInteger(num) || num < 0) return null;
  return num;
}
