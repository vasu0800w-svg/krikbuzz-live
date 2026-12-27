import fs from "node:fs";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

let ready = false;
let reason = "not-configured";

function loadServiceAccount() {
  if (process.env.FIRESTORE_DISABLED === "1") return null;
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    return JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  }
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (projectId && clientEmail && privateKey) {
    return {
      project_id: projectId,
      client_email: clientEmail,
      private_key: privateKey.replace(/\\n/g, "\n"),
    };
  }
  if (projectId && process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, "utf8"));
  }
  return null;
}

export function initFirestore() {
  if (ready) return authStoreStatus();
  if (process.env.FIRESTORE_DISABLED === "1") {
    reason = "disabled";
    return authStoreStatus();
  }
  try {
    const account = loadServiceAccount();
    if (!account) {
      reason = "not-configured";
      return authStoreStatus();
    }
    if (!getApps().length) {
      initializeApp({
        credential: cert(account),
        projectId: account.project_id || process.env.FIREBASE_PROJECT_ID,
      });
    }
    getFirestore();
    ready = true;
    reason = "ready";
  } catch (error) {
    ready = false;
    reason = "invalid-credentials";
    console.error("Firestore login unavailable, using local accounts:", error.message);
  }
  return authStoreStatus();
}

export function firestoreReady() {
  return ready;
}

export function authStoreStatus() {
  return { provider: ready ? "firestore" : "sqlite", ready, reason };
}

function users() {
  return getFirestore().collection("users");
}

function emails() {
  return getFirestore().collection("userEmails");
}

function toUser(id, data) {
  if (!data) return null;
  return {
    id,
    email: data.email,
    password_hash: data.passwordHash,
    name: data.name,
    role: data.role,
    created_at: data.createdAt,
  };
}

export async function findFirestoreUserByEmail(email) {
  if (!ready) return null;
  const emailDoc = await emails().doc(email).get();
  if (!emailDoc.exists) return null;
  const userId = emailDoc.data()?.userId;
  if (!userId) return null;
  const userDoc = await users().doc(userId).get();
  return userDoc.exists ? toUser(userDoc.id, userDoc.data()) : null;
}

export async function findFirestoreUserById(id) {
  if (!ready || !id) return null;
  const userDoc = await users().doc(id).get();
  return userDoc.exists ? toUser(userDoc.id, userDoc.data()) : null;
}

export async function saveFirestoreUser(user) {
  if (!ready) return false;
  const db = getFirestore();
  const emailRef = emails().doc(user.email);
  const userRef = users().doc(user.id);
  await db.runTransaction(async (tx) => {
    const existing = await tx.get(emailRef);
    if (existing.exists && existing.data()?.userId !== user.id) {
      const error = new Error("Email already registered");
      error.status = 409;
      error.code = "EXISTS";
      throw error;
    }
    tx.set(emailRef, { userId: user.id, email: user.email });
    tx.set(userRef, {
      email: user.email,
      passwordHash: user.password_hash,
      name: user.name,
      role: user.role,
      createdAt: user.created_at,
    });
  });
  return true;
}
