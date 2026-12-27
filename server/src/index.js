import "dotenv/config";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import compression from "compression";
import cors from "cors";
import { seedAdmin } from "./auth.js";
import { initFirestore } from "./firestore.js";
import { attachHub } from "./hub.js";
import { router } from "./routes.js";
import { ensureDemoMatch, startSimulator } from "./simulator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT) || 4000;

app.use(compression());
app.use(cors());
app.use(express.json({ limit: "32kb" }));
app.use("/api", router);

const clientDist = path.resolve(__dirname, "../../client/dist");
app.use(
  express.static(clientDist, {
    etag: true,
    setHeaders(res, filePath) {
      if (filePath.endsWith("sw.js") || filePath.endsWith(".html")) {
        res.setHeader("Cache-Control", "no-cache");
      } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      } else if (filePath.endsWith(".mp4")) {
        res.setHeader("Cache-Control", "public, max-age=86400");
      }
    },
  }),
);
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api") || req.path.startsWith("/ws")) return next();
  res.sendFile(path.join(clientDist, "index.html"), (error) => {
    if (error) next();
  });
});

const authStore = initFirestore();
await seedAdmin();
ensureDemoMatch();

const server = http.createServer(app);
attachHub(server);

server.listen(port, "0.0.0.0", () => {
  startSimulator();
  console.log(`Krikbuzz Live listening on http://localhost:${port} (accounts: ${authStore.provider})`);
});
