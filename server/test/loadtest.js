import { WebSocket } from "ws";

const base = process.argv[2] || "http://localhost:4000";
const clients = Number(process.argv[3] || 50);
const seconds = Number(process.argv[4] || 12);
const wsBase = base.replace("http", "ws");

const match = await fetch(`${base}/api/matches/demo`).then((res) => res.json());
const since = match.match.lastSeq || 0;
const stats = { received: 0, late: 0, disorder: 0, maxDelayMs: 0 };

function connect() {
  return new Promise((resolve) => {
    const socket = new WebSocket(`${wsBase}/ws?matchId=demo&since=${since}`);
    let last = since;
    let live = false;
    socket.on("message", (data) => {
      const event = JSON.parse(data.toString());
      if (event.type === "synced") {
        live = true;
        return;
      }
      if (!live || event.type !== "ball") return;
      const delay = Date.now() - new Date(event.ts).getTime();
      stats.received += 1;
      stats.maxDelayMs = Math.max(stats.maxDelayMs, delay);
      if (delay > 1000) stats.late += 1;
      if (event.seq <= last) stats.disorder += 1;
      last = event.seq;
    });
    socket.on("open", () => resolve(socket));
    socket.on("error", () => resolve(socket));
  });
}

const sockets = await Promise.all(Array.from({ length: clients }, () => connect()));
await new Promise((r) => setTimeout(r, seconds * 1000));
sockets.forEach((socket) => socket.close());
console.log(JSON.stringify({ clients, seconds, since, ...stats }, null, 2));
if (stats.disorder || stats.late || stats.received < clients) process.exitCode = 1;
