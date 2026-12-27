import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { db, nowIso } from "./db.js";
import {
  findFirestoreUserByEmail,
  findFirestoreUserById,
  firestoreReady,
  saveFirestoreUser,
} from "./firestore.js";

const JWT_SECRET = process.env.JWT_SECRET || "krikbuzz-dev-secret-change-me";
const userCache = new Map();

function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString("hex");
    crypto.scrypt(password, salt, 64, (error, hash) => {
      if (error) reject(error);
      else resolve(`${salt}:${hash.toString("hex")}`);
    });
  });
}

function verifyPassword(password, stored) {
  return new Promise((resolve) => {
    const [salt, hash] = String(stored || "").split(":");
    if (!salt || !hash) return resolve(false);
    crypto.scrypt(password, salt, 64, (error, next) => {
      if (error) return resolve(false);
      const prev = Buffer.from(hash, "hex");
      if (prev.length !== next.length) return resolve(false);
      resolve(crypto.timingSafeEqual(prev, next));
    });
  });
}

export function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));
}

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, name: user.name, email: user.email }, JWT_SECRET, {
    expiresIn: "7d",
  });
}

export function publicUser(row) {
  return { id: row.id, email: row.email, name: row.name, role: row.role };
}

function remember(user) {
  if (!user) return null;
  const safe = publicUser(user);
  userCache.set(user.id, safe);
  return safe;
}

function findLocalByEmail(email) {
  return db.prepare("SELECT * FROM users WHERE email = ?").get(normalizeEmail(email));
}

function findLocalById(id) {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
}

function mirrorLocal(user) {
  db.prepare(
    `INSERT INTO users (id, email, password_hash, name, role, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       email = excluded.email,
       password_hash = excluded.password_hash,
       name = excluded.name,
       role = excluded.role`,
  ).run(user.id, user.email, user.password_hash, user.name, user.role, user.created_at || nowIso());
  return findLocalById(user.id);
}

function insertLocal(user) {
  try {
    db.prepare(
      "INSERT INTO users (id, email, password_hash, name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(user.id, user.email, user.password_hash, user.name, user.role, user.created_at);
  } catch (error) {
    if (String(error.message).includes("UNIQUE")) {
      const exists = new Error("Email already registered");
      exists.status = 409;
      exists.code = "EXISTS";
      throw exists;
    }
    throw error;
  }
  return findLocalById(user.id);
}

export async function registerUser({ email, password, name, role = "fan" }) {
  const normalized = normalizeEmail(email);
  const cleanName = String(name || "").trim().slice(0, 40);
  if (!validEmail(normalized) || !cleanName || String(password || "").length < 6) {
    const error = new Error("email, password and name are required");
    error.status = 400;
    error.code = "INVALID";
    throw error;
  }
  if (findLocalByEmail(normalized) || (firestoreReady() && (await findFirestoreUserByEmail(normalized)))) {
    const error = new Error("Email already registered");
    error.status = 409;
    error.code = "EXISTS";
    throw error;
  }
  const user = {
    id: crypto.randomUUID(),
    email: normalized,
    password_hash: await hashPassword(password),
    name: cleanName,
    role: role === "admin" ? "admin" : "fan",
    created_at: nowIso(),
  };
  if (firestoreReady()) await saveFirestoreUser(user);
  const saved = insertLocal(user);
  remember(saved);
  return saved;
}

export async function authenticate(email, password) {
  const normalized = normalizeEmail(email);
  let user = firestoreReady() ? await findFirestoreUserByEmail(normalized) : null;
  if (user) user = mirrorLocal(user);
  if (!user) user = findLocalByEmail(normalized);
  if (!user || !(await verifyPassword(password || "", user.password_hash))) return null;
  if (firestoreReady()) {
    await saveFirestoreUser(user).catch((error) => {
      if (error.code !== "EXISTS") console.error("Firestore account sync failed:", error.message);
    });
  }
  remember(user);
  return user;
}

export async function seedAdmin() {
  const email = normalizeEmail(process.env.ADMIN_EMAIL || "admin@krikbuzz.live");
  const password = process.env.ADMIN_PASSWORD || "Admin123!";
  const existing = findLocalByEmail(email) || (firestoreReady() ? await findFirestoreUserByEmail(email) : null);
  if (existing) {
    if (firestoreReady()) await saveFirestoreUser(existing).catch(() => {});
    if (!findLocalById(existing.id)) mirrorLocal(existing);
    return remember(existing);
  }
  return registerUser({ email, password, name: "Match Admin", role: "admin" });
}

async function resolveUser(token) {
  const payload = jwt.verify(token, JWT_SECRET);
  if (userCache.has(payload.sub)) return userCache.get(payload.sub);
  const stored = findLocalById(payload.sub) || (firestoreReady() ? await findFirestoreUserById(payload.sub) : null);
  if (stored) {
    if (!findLocalById(stored.id)) mirrorLocal(stored);
    return remember(stored);
  }
  return { id: payload.sub, role: payload.role, name: payload.name, email: payload.email };
}

export function authOptional(req, _res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    req.user = null;
    return next();
  }
  resolveUser(token)
    .then((user) => {
      req.user = user;
      next();
    })
    .catch(() => {
      req.user = null;
      next();
    });
}

export function requireAuth(req, res, next) {
  authOptional(req, res, () => {
    if (!req.user) return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Sign in required" } });
    next();
  });
}

export function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== "admin") {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Admin only" } });
    }
    next();
  });
}
