import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { WebSocket } from "ws";

const port = 4100 + Math.floor(Math.random() * 200);
const dbPath = path.join(os.tmpdir(), `krikbuzz-test-${process.pid}.db`);
const base = `http://127.0.0.1:${port}`;

let child;

async function waitForHealth() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("server did not start");
}

async function json(pathname, options) {
  const res = await fetch(`${base}${pathname}`, options);
  const body = await res.json();
  return { res, body };
}

test.before(async () => {
  child = spawn(process.execPath, ["server/src/index.js"], {
    cwd: path.resolve("."),
    env: {
      ...process.env,
      PORT: String(port),
      DB_PATH: dbPath,
      JWT_SECRET: "test-secret",
      ADMIN_EMAIL: "admin@krikbuzz.live",
      ADMIN_PASSWORD: "Admin123!",
      FIRESTORE_DISABLED: "1",
    },
    stdio: "ignore",
  });
  await waitForHealth();
});

test.after(() => {
  child?.kill("SIGTERM");
  for (const suffix of ["", "-wal", "-shm"]) {
    fs.rmSync(dbPath + suffix, { force: true });
  }
});

test("health contract", async () => {
  const { res, body } = await json("/api/health");
  assert.equal(res.status, 200);
  assert.deepEqual(body, { status: "ok" });
});

test("signup login and roles", async () => {
  const email = `fan${Date.now()}@example.com`;
  const signup = await json("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "secret1", name: "Fan One" }),
  });
  assert.equal(signup.res.status, 201);
  assert.ok(signup.body.token);
  assert.equal(signup.body.user.role, "fan");

  const login = await json("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "secret1" }),
  });
  assert.equal(login.res.status, 200);
  assert.ok(login.body.token);

  const fanSim = await fetch(`${base}/api/matches/demo/simulate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${signup.body.token}`, "Content-Type": "application/json" },
    body: "{}",
  });
  assert.equal(fanSim.status, 403);

  const anon = await fetch(`${base}/api/matches/demo/simulate`, { method: "POST" });
  assert.equal(anon.status, 401);
});

test("matches, balls since, and invalid since", async () => {
  const matches = await json("/api/matches");
  assert.ok(matches.body.matches.some((match) => match.id === "demo"));

  await new Promise((r) => setTimeout(r, 3000));
  const all = await json("/api/matches/demo/balls?since=0");
  assert.ok(Array.isArray(all.body.balls));
  assert.ok(all.body.balls.length >= 1);
  assert.equal(all.body.balls[0].type, "ball");
  const firstSeq = all.body.balls[0].seq;
  const later = await json(`/api/matches/demo/balls?since=${firstSeq}`);
  assert.ok(later.body.balls.every((ball) => ball.seq > firstSeq));

  const bad = await fetch(`${base}/api/matches/demo/balls?since=abc`);
  assert.equal(bad.status, 400);
});

test("websocket replays missed balls in order", async () => {
  const snapshot = await json("/api/matches/demo/balls?since=0");
  const last = snapshot.body.balls.at(-1)?.seq || 0;
  await new Promise((r) => setTimeout(r, 2800));

  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=${Math.max(0, last - 1)}`);
  const seen = [];
  socket.on("message", (data) => {
    const event = JSON.parse(data.toString());
    if (event.type === "ball") seen.push(event.seq);
  });
  await once(socket, "open");
  await new Promise((r) => setTimeout(r, 1200));
  socket.close();
  assert.ok(seen.length >= 1);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] > seen[i - 1]);
});

test("predictions lock, duplicates, chat moderation, ask grounding", async () => {
  const email = `pred${Date.now()}@example.com`;
  const signup = await json("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "secret1", name: "Predictor" }),
  });
  const token = signup.body.token;
  const match = await json("/api/matches/demo");
  const next = match.body.match.nextOver;
  assert.ok(next);

  const first = await json("/api/matches/demo/predictions", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ innings: next.innings, over: next.over, bucket: "6-10" }),
  });
  assert.equal(first.res.status, 201);

  const dup = await json("/api/matches/demo/predictions", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ innings: next.innings, over: next.over, bucket: "0-5" }),
  });
  assert.equal(dup.res.status, 409);

  const abuse = await fetch(`${base}/api/matches/demo/chat`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ text: "You idiot" }),
  });
  assert.equal(abuse.status, 422);

  const ask = await json("/api/matches/demo/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question: "Who is the top scorer?" }),
  });
  assert.equal(ask.res.status, 200);
  assert.equal(typeof ask.body.answer, "string");

  const refuse = await json("/api/matches/demo/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question: "What is the weather in Mumbai?" }),
  });
  assert.match(refuse.body.answer, /only answer/i);
});
