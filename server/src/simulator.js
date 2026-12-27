import crypto from "node:crypto";
import { db, getMatch, nowIso, parseMatch, withTransaction, cycleBalls } from "./db.js";
import { applyDelivery, emptyInnings, inningsEnded, isOverComplete, overRuns } from "./scoring.js";
import { scoreOpenPredictions } from "./predictions.js";
import { broadcast } from "./hub.js";
import { queueCommentary } from "./ai.js";

const INDIA = ["Rohit Sharma", "Shubman Gill", "Virat Kohli", "Suryakumar Yadav", "Rishabh Pant", "Hardik Pandya", "Ravindra Jadeja", "Axar Patel", "Kuldeep Yadav", "Jasprit Bumrah", "Mohammed Siraj"];
const AUSTRALIA = ["Travis Head", "David Warner", "Mitchell Marsh", "Steve Smith", "Glenn Maxwell", "Marcus Stoinis", "Cameron Green", "Pat Cummins", "Mitchell Starc", "Adam Zampa", "Josh Hazlewood"];

const TEAMS = {
  India: INDIA,
  Australia: AUSTRALIA,
};

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function weighted(pairs) {
  const total = pairs.reduce((sum, [, w]) => sum + w, 0);
  let roll = Math.random() * total;
  for (const [value, weight] of pairs) {
    roll -= weight;
    if (roll <= 0) return value;
  }
  return pairs[pairs.length - 1][0];
}

export function defaultState() {
  return {
    innings: 1,
    batting: "India",
    bowling: "Australia",
    striker: INDIA[0],
    nonStriker: INDIA[1],
    nextBatter: 2,
    bowler: AUSTRALIA[7],
    lastBowler: null,
    legalInOver: 0,
    currentOver: 1,
    inningsState: emptyInnings(1, "India", "Australia"),
    firstInningsRuns: null,
    result: null,
  };
}

function nextBowler(bowlingTeam, lastBowler) {
  const pool = TEAMS[bowlingTeam].slice(6);
  const options = pool.filter((name) => name !== lastBowler);
  return pick(options.length ? options : pool);
}

function rotateStrike(state) {
  const tmp = state.striker;
  state.striker = state.nonStriker;
  state.nonStriker = tmp;
}

function makeDelivery(state) {
  const kind = weighted([
    ["dot", 32],
    ["one", 28],
    ["two", 10],
    ["three", 2],
    ["four", 12],
    ["six", 6],
    ["wide", 4],
    ["noball", 2],
    ["bye", 1],
    ["wicket", 3],
  ]);

  const base = {
    batter: state.striker,
    bowler: state.bowler,
    extraType: null,
    legal: true,
    wicket: false,
    wicketType: null,
    batRuns: 0,
    extras: 0,
    runs: 0,
  };

  if (kind === "wide") {
    const extra = Math.random() < 0.15 ? 1 : 0;
    return { ...base, extraType: "wide", legal: false, extras: 1 + extra, runs: 1 + extra };
  }
  if (kind === "noball") {
    const batRuns = weighted([[0, 4], [1, 3], [2, 1], [4, 2], [6, 1]]);
    return { ...base, extraType: "noball", legal: false, extras: 1, batRuns, runs: 1 + batRuns };
  }
  if (kind === "bye") {
    const extras = weighted([[1, 3], [2, 1], [4, 1]]);
    return { ...base, extraType: "bye", extras, runs: extras };
  }
  if (kind === "wicket") {
    return {
      ...base,
      wicket: true,
      wicketType: pick(["bowled", "caught", "lbw", "run out", "stumped"]),
    };
  }
  const batRuns = { dot: 0, one: 1, two: 2, three: 3, four: 4, six: 6 }[kind];
  return { ...base, batRuns, runs: batRuns };
}

function startNextInnings(state, match) {
  state.innings = 2;
  state.batting = match.teamB;
  state.bowling = match.teamA;
  state.striker = TEAMS[state.batting][0];
  state.nonStriker = TEAMS[state.batting][1];
  state.nextBatter = 2;
  state.bowler = nextBowler(state.bowling, null);
  state.lastBowler = null;
  state.legalInOver = 0;
  state.currentOver = 1;
  state.firstInningsRuns = state.inningsState.runs;
  state.inningsState = emptyInnings(2, state.batting, state.bowling);
}

function resetCycle(match) {
  const state = defaultState();
  db.prepare(
    "UPDATE matches SET cycle = ?, status = ?, state_json = ?, updated_at = ? WHERE id = ?",
  ).run(match.cycle + 1, "live", JSON.stringify(state), nowIso(), match.id);
}

export function ensureDemoMatch() {
  const existing = getMatch("demo");
  if (existing) return parseMatch(existing);
  const state = defaultState();
  db.prepare(
    `INSERT INTO matches (id, title, team_a, team_b, status, cycle, last_seq, paused, state_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run("demo", "India vs Australia", "India", "Australia", "live", 1, 0, 0, JSON.stringify(state), nowIso());
  return parseMatch(getMatch("demo"));
}

export function bowlBall(matchId = "demo") {
  const committed = withTransaction(() => {
    const row = getMatch(matchId);
    if (!row) {
      const error = new Error("Match not found");
      error.status = 404;
      throw error;
    }
    if (row.paused) return null;
    const match = parseMatch(row);
    const state = match.state;
    if (state.result) {
      resetCycle(match);
      return { looped: true };
    }

    const delivery = makeDelivery(state);
    const seq = match.lastSeq + 1;
    const ballInOver = state.legalInOver + 1;
    const inningsBefore = state.inningsState;
    const inningsAfter = applyDelivery(inningsBefore, delivery);

    const payload = {
      type: "ball",
      seq,
      matchId,
      cycle: match.cycle,
      innings: state.innings,
      over: state.currentOver,
      ball: ballInOver,
      batter: delivery.batter,
      bowler: delivery.bowler,
      runs: delivery.runs,
      batRuns: delivery.batRuns,
      extras: delivery.extras,
      extraType: delivery.extraType,
      legal: delivery.legal,
      wicket: delivery.wicket,
      wicketType: delivery.wicketType,
      score: {
        runs: inningsAfter.runs,
        wickets: inningsAfter.wickets,
        overs: inningsAfter.overs,
        runRate: inningsAfter.runRate,
        legalBalls: inningsAfter.legalBalls,
        batting: inningsAfter.batting,
      },
      commentary: null,
      ts: nowIso(),
    };

    db.prepare(
      `INSERT INTO balls (
        id, match_id, seq, cycle, innings, over, ball_in_over, batter, bowler, runs, bat_runs, extras,
        extra_type, legal, wicket, wicket_type, commentary, payload_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      crypto.randomUUID(),
      matchId,
      seq,
      match.cycle,
      payload.innings,
      payload.over,
      payload.ball,
      payload.batter,
      payload.bowler,
      payload.runs,
      payload.batRuns,
      payload.extras,
      payload.extraType,
      payload.legal ? 1 : 0,
      payload.wicket ? 1 : 0,
      payload.wicketType,
      null,
      JSON.stringify(payload),
      payload.ts,
    );

    state.inningsState = inningsAfter;
    if (delivery.legal) state.legalInOver += 1;

    if (delivery.wicket) {
      const xi = TEAMS[state.batting];
      if (state.nextBatter < xi.length) {
        state.striker = xi[state.nextBatter];
        state.nextBatter += 1;
      }
    } else if (delivery.batRuns % 2 === 1) {
      rotateStrike(state);
    }

    const balls = cycleBalls(matchId, match.cycle);
    let overJustEnded = false;
    if (state.legalInOver >= 6) {
      overJustEnded = true;
      const finishedOver = state.currentOver;
      scoreOpenPredictions(matchId, match.cycle, state.innings, finishedOver, balls);
      state.currentOver += 1;
      state.legalInOver = 0;
      state.lastBowler = state.bowler;
      state.bowler = nextBowler(state.bowling, state.lastBowler);
      rotateStrike(state);
    }

    const ended = inningsEnded(inningsAfter);
    const chased = state.innings === 2 && state.firstInningsRuns != null && inningsAfter.runs > state.firstInningsRuns;
    if (ended || chased) {
      if (state.legalInOver > 0) {
        scoreOpenPredictions(matchId, match.cycle, state.innings, state.currentOver, balls);
      }
      if (state.innings === 1) {
        startNextInnings(state, match);
      } else {
        const target = (state.firstInningsRuns || 0) + 1;
        if (inningsAfter.runs >= target) {
          state.result = `${state.batting} won by ${10 - inningsAfter.wickets} wickets`;
        } else if (inningsAfter.runs === state.firstInningsRuns) {
          state.result = "Match tied";
        } else {
          state.result = `${state.bowling} won by ${state.firstInningsRuns - inningsAfter.runs} runs`;
        }
      }
    }

    db.prepare("UPDATE matches SET last_seq = ?, status = ?, state_json = ?, updated_at = ? WHERE id = ?").run(
      seq,
      state.result ? "complete" : "live",
      JSON.stringify(state),
      nowIso(),
      matchId,
    );

    return { payload, overJustEnded, result: state.result };
  });

  if (!committed) return null;
  if (committed.looped) {
    broadcast(matchId, { type: "cycle", matchId });
    return committed;
  }

  broadcast(matchId, committed.payload);
  queueCommentary(matchId, committed.payload);
  if (committed.overJustEnded || committed.result) {
    broadcast(matchId, { type: "leaderboard", matchId });
  }
  if (committed.result) {
    broadcast(matchId, { type: "result", matchId, result: committed.result });
  }
  return committed;
}

export function setPaused(matchId, paused) {
  db.prepare("UPDATE matches SET paused = ?, updated_at = ? WHERE id = ?").run(paused ? 1 : 0, nowIso(), matchId);
}

let timer = null;

export function startSimulator() {
  ensureDemoMatch();
  if (timer) return;
  const tick = () => {
    try {
      bowlBall("demo");
    } catch (error) {
      console.error("simulator tick failed", error);
    }
    timer = setTimeout(tick, 2500);
  };
  timer = setTimeout(tick, 1200);
}

export function stopSimulator() {
  if (timer) clearTimeout(timer);
  timer = null;
}

export { isOverComplete, overRuns };
