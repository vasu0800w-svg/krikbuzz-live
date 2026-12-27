# Krikbuzz Live

A mobile-first live cricket match centre. The `demo` match stays live, every ball is stored with a sequence number, and reconnecting fans catch up without missing a delivery.

## Run

```bash
npm install
npm install --prefix client
npm run build
npm start
```

Open [http://localhost:4000](http://localhost:4000).

## Deploy

The app is one Node process: API, WebSocket hub, simulator, and the built client.

For a durable live link, deploy this repo to Render using `render.yaml`, or any Node host that supports WebSockets. Keep the process awake. A sleeping free instance will fail the 50-client live test.

Set `JWT_SECRET`, and optionally `GEMINI_API_KEY` or `GROQ_API_KEY`. Render reads `PORT` automatically. The health check is `GET /api/health`.

## Accounts

Signup and login keep the same endpoints: `POST /api/auth/signup` and `POST /api/auth/login`.

When `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` are set, fan accounts are stored in Firestore and mirrored locally so chat and predictions stay fast. Without those values the same screens use the local database, so the demo still runs. `GET /api/auth/status` reports which store is active.

Create a Firestore database, then add a service account with Cloud Datastore User or Firebase Admin access. Put the private key in `.env` with `\n` line breaks.

For UI work with hot reload:

```bash
npm run dev
npm run dev:client
```

Then open [http://localhost:5173](http://localhost:5173).

## Demo accounts

- Admin: `admin@krikbuzz.live` / `Admin123!`
- Fans: create an account from the site. Public signup always creates a `fan`.

## Contract

- `GET /api/health` → `{ "status": "ok" }`
- `POST /api/auth/signup` `{email,password,name}`
- `POST /api/auth/login` `{email,password}`
- `GET /api/auth/status` → `{ "provider": "firestore" | "sqlite", "ready": true|false }`
- `GET /api/matches`
- `GET /api/matches/:id/balls?since=<seq>` → `{ "balls": [...] }`
- WebSocket `/ws?matchId=<id>&since=<seq>`
- `POST /api/matches/:id/predictions` `{innings, over, bucket}`
- `GET /api/matches/:id/leaderboard`
- `POST /api/matches/:id/chat` `{text}`
- `POST /api/matches/:id/ask` `{question}` → `{ "answer": "..." }`
- `POST /api/matches/:id/simulate` admin only

## Tests

```bash
npm test
npm run loadtest -- http://localhost:4000 50 12
```

## AI

Set `GEMINI_API_KEY` or `GROQ_API_KEY` in `.env`. Without a key, commentary, Ask the match, Help, and moderation still work from grounded templates and rules. The live ball path never waits for the model.

## Walkthrough notes

See [WALKTHROUGH.md](WALKTHROUGH.md).
