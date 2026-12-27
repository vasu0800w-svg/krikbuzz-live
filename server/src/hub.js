import { WebSocketServer } from "ws";
import { ballsAfter, cycleStartSeq, getMatch } from "./db.js";

const rooms = new Map();

function room(matchId) {
  if (!rooms.has(matchId)) rooms.set(matchId, new Set());
  return rooms.get(matchId);
}

function send(socket, payload) {
  if (socket.readyState === 1) socket.send(JSON.stringify(payload));
}

export function attachHub(server) {
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (socket, req) => {
    const url = new URL(req.url, "http://localhost");
    const matchId = url.searchParams.get("matchId");
    const sinceRaw = url.searchParams.get("since");
    const since = sinceRaw == null || sinceRaw === "" ? 0 : Number(sinceRaw);

    if (!matchId || !getMatch(matchId) || !Number.isInteger(since) || since < 0) {
      send(socket, { type: "error", message: "Invalid matchId or since" });
      socket.close(1008, "Invalid query");
      return;
    }

    const client = {
      socket,
      matchId,
      lastSent: since,
      catchingUp: true,
      buffer: [],
    };
    room(matchId).add(client);

    try {
      const match = getMatch(matchId);
      const cycleStart = cycleStartSeq(matchId, match.cycle);
      const replaySince = cycleStart && since < cycleStart ? cycleStart - 1 : since;
      const missed = ballsAfter(matchId, replaySince);
      for (const ball of missed) {
        send(socket, ball);
        client.lastSent = ball.seq;
      }
      client.catchingUp = false;
      const buffered = client.buffer.splice(0).sort((a, b) => (a.seq || 0) - (b.seq || 0));
      for (const event of buffered) {
        if (event.type === "ball" && event.seq <= client.lastSent) continue;
        send(socket, event);
        if (event.type === "ball") client.lastSent = event.seq;
      }
      send(socket, { type: "synced", matchId, lastSeq: client.lastSent });
    } catch (error) {
      send(socket, { type: "error", message: "Replay failed" });
      socket.close(1011, "Replay failed");
      room(matchId).delete(client);
      return;
    }

    socket.on("close", () => {
      room(matchId).delete(client);
    });
  });

  return wss;
}

export function broadcast(matchId, event) {
  const clients = room(matchId);
  for (const client of clients) {
    if (client.catchingUp) {
      client.buffer.push(event);
      continue;
    }
    if (event.type === "ball" && event.seq <= client.lastSent) continue;
    send(client.socket, event);
    if (event.type === "ball") client.lastSent = event.seq;
  }
}

export function clientCount(matchId) {
  return room(matchId).size;
}
