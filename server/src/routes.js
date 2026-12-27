import { Router } from "express";
import { authenticate, publicUser, registerUser, requireAdmin, requireAuth, signToken, validEmail } from "./auth.js";
import { authStoreStatus } from "./firestore.js";
import { getBalls, getMatchDetail, listMatches, parseSince } from "./matches.js";
import { bowlBall, setPaused } from "./simulator.js";
import { leaderboard, myPredictions, placePrediction } from "./predictions.js";
import { listChat, postChat } from "./chat.js";
import { aiStatus, askMatch, inningsSummary } from "./ai.js";
import { answerHelp } from "./help.js";
import { broadcast } from "./hub.js";
import { getMatch } from "./db.js";

export const router = Router();

function fail(res, error) {
  const status = error.status || 500;
  res.status(status).json({ error: { code: error.code || "ERROR", message: error.message || "Server error" } });
}

router.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

router.get("/ai/status", (_req, res) => {
  res.json(aiStatus());
});

router.get("/auth/status", (_req, res) => {
  res.json(authStoreStatus());
});

router.post("/auth/signup", async (req, res) => {
  try {
    const { email, password, name } = req.body || {};
    if (!email || !password || !name || !validEmail(email)) {
      return res.status(400).json({ error: { code: "INVALID", message: "email, password and name are required" } });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: { code: "INVALID", message: "password must be at least 6 characters" } });
    }
    const user = await registerUser({ email, password, name, role: "fan" });
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  } catch (error) {
    fail(res, error);
  }
});

router.post("/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const user = await authenticate(email, password);
    if (!user) {
      return res.status(401).json({ error: { code: "INVALID", message: "Invalid email or password" } });
    }
    res.json({ token: signToken(user), user: publicUser(user) });
  } catch (error) {
    fail(res, error);
  }
});

router.get("/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.get("/matches", (_req, res) => {
  res.json({ matches: listMatches() });
});

router.get("/matches/:id", (req, res) => {
  const match = getMatchDetail(req.params.id);
  if (!match) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Match not found" } });
  res.json({ match });
});

router.get("/matches/:id/balls", (req, res) => {
  const since = parseSince(req.query.since);
  if (since == null) {
    return res.status(400).json({ error: { code: "INVALID_SINCE", message: "since must be a non-negative integer" } });
  }
  const cycle = req.query.cycle == null || req.query.cycle === "" ? null : Number(req.query.cycle);
  if (cycle != null && (!Number.isInteger(cycle) || cycle < 1)) {
    return res.status(400).json({ error: { code: "INVALID_CYCLE", message: "cycle must be a positive integer" } });
  }
  const balls = getBalls(req.params.id, since, cycle);
  if (!balls) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Match not found" } });
  res.json({ balls });
});

router.post("/matches/:id/predictions", requireAuth, (req, res) => {
  try {
    if (!getMatch(req.params.id)) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Match not found" } });
    }
    const saved = placePrediction({ user: req.user, matchId: req.params.id, ...req.body });
    res.status(201).json(saved);
  } catch (error) {
    fail(res, error);
  }
});

router.get("/matches/:id/predictions/me", requireAuth, (req, res) => {
  if (!getMatch(req.params.id)) {
    return res.status(404).json({ error: { code: "NOT_FOUND", message: "Match not found" } });
  }
  res.json({ predictions: myPredictions(req.user.id, req.params.id) });
});

router.get("/matches/:id/leaderboard", (req, res) => {
  const board = leaderboard(req.params.id);
  if (!board) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Match not found" } });
  res.json(board);
});

router.get("/matches/:id/chat", (req, res) => {
  if (!getMatch(req.params.id)) {
    return res.status(404).json({ error: { code: "NOT_FOUND", message: "Match not found" } });
  }
  const since = parseSince(req.query.since);
  if (since == null) {
    return res.status(400).json({ error: { code: "INVALID_SINCE", message: "since must be a non-negative integer" } });
  }
  res.json({ messages: listChat(req.params.id, since) });
});

router.post("/matches/:id/chat", requireAuth, async (req, res) => {
  try {
    if (!getMatch(req.params.id)) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Match not found" } });
    }
    const message = await postChat({ matchId: req.params.id, user: req.user, text: req.body?.text });
    broadcast(req.params.id, { type: "chat", matchId: req.params.id, message });
    res.status(201).json(message);
  } catch (error) {
    fail(res, error);
  }
});

router.post("/matches/:id/ask", async (req, res) => {
  try {
    const result = await askMatch(req.params.id, req.body?.question);
    res.json(result);
  } catch (error) {
    fail(res, error);
  }
});

router.get("/matches/:id/summary", async (req, res) => {
  if (!getMatch(req.params.id)) {
    return res.status(404).json({ error: { code: "NOT_FOUND", message: "Match not found" } });
  }
  res.json({ summary: await inningsSummary(req.params.id) });
});

router.post("/matches/:id/simulate", requireAdmin, (req, res) => {
  try {
    if (!getMatch(req.params.id)) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Match not found" } });
    }
    const action = req.body?.action;
    if (action === "pause") {
      setPaused(req.params.id, true);
      return res.json({ status: "paused" });
    }
    if (action === "resume") {
      setPaused(req.params.id, false);
      return res.json({ status: "live" });
    }
    const result = bowlBall(req.params.id);
    res.json({ status: "ok", ball: result?.payload || null });
  } catch (error) {
    fail(res, error);
  }
});

router.post("/help", (req, res) => {
  try {
    res.json(answerHelp(req.body?.question));
  } catch (error) {
    fail(res, error);
  }
});
