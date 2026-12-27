import { cycleBalls, parseMatch, getMatch, updateBallCommentary } from "./db.js";
import { scoreFromBalls, topBowler, topScorer } from "./scoring.js";
import { broadcast } from "./hub.js";
import { templateCommentary } from "./commentary.js";

const ABUSE = [
  "idiot",
  "stupid",
  "hate",
  "kill",
  "abuse",
  "fuck",
  "shit",
  "bitch",
  "bastard",
  "chutiya",
  "madarchod",
  "bhenchod",
  "harami",
  "gandu",
];

function extractNumbers(text) {
  return (String(text).match(/\d+(?:\.\d+)?/g) || []).map(String);
}

function allowedNumbers(facts) {
  return new Set(extractNumbers(JSON.stringify(facts)));
}

export function verifyGrounded(answer, facts) {
  const allowed = allowedNumbers(facts);
  return extractNumbers(answer).every((num) => allowed.has(num));
}

export function aiStatus() {
  if (process.env.GEMINI_API_KEY) return { provider: "gemini", ready: true };
  if (process.env.GROQ_API_KEY) return { provider: "groq", ready: true };
  return { provider: "gemini", ready: false };
}

async function callGemini(prompt) {
  const gemini = process.env.GEMINI_API_KEY;
  if (!gemini) return null;
  const models = ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-flash-latest"];
  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": gemini },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 1024 },
          }),
          signal: controller.signal,
        },
      );
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        console.error("Gemini request failed", model, response.status, json.error?.message || json.error?.status || "");
        continue;
      }
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (text) return text;
    } catch (error) {
      console.error("Gemini request failed", model, error.name);
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

async function callLlm(prompt) {
  const geminiText = await callGemini(prompt);
  if (geminiText) return geminiText;
  const groq = process.env.GROQ_API_KEY;
  if (!groq) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${groq}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        temperature: 0.2,
        messages: [{ role: "user", content: prompt }],
      }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const json = await response.json();
    return json.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export { templateCommentary };

export function queueCommentary(matchId, ball) {
  setImmediate(async () => {
    const facts = {
      batter: ball.batter,
      bowler: ball.bowler,
      runs: ball.runs,
      batRuns: ball.batRuns,
      extras: ball.extras,
      extraType: ball.extraType,
      wicket: ball.wicket,
      wicketType: ball.wicketType,
      score: ball.score,
      seq: ball.seq,
    };
    const line = templateCommentary(ball);
    const updated = updateBallCommentary(matchId, ball.seq, line);
    if (updated) broadcast(matchId, { type: "commentary", matchId, seq: ball.seq, text: line });
  });
}

export async function moderateText(text) {
  const lower = text.toLowerCase();
  if (ABUSE.some((word) => lower.includes(word))) return { allowed: false, source: "rules" };
  const llm = await callLlm(
    `Classify this fan chat message as ALLOW or BLOCK. BLOCK only for abuse, hate, threats, or sexual harassment. Reply with one word.\nMessage: ${text}`,
  );
  if (llm && /^block\b/i.test(llm)) return { allowed: false, source: "llm" };
  return { allowed: true, source: llm ? "llm" : "rules" };
}

function matchFacts(matchId) {
  const match = parseMatch(getMatch(matchId));
  if (!match) return null;
  const balls = cycleBalls(matchId, match.cycle);
  const innings = scoreFromBalls(balls, [match.teamA, match.teamB]);
  const current = innings[innings.length - 1] || null;
  return {
    match: match.title,
    cycle: match.cycle,
    status: match.status,
    result: match.state.result,
    ballsBowled: balls.length,
    current: current
      ? {
          innings: current.number,
          batting: current.batting,
          bowling: current.bowling,
          runs: current.runs,
          wickets: current.wickets,
          overs: current.overs,
          runRate: current.runRate,
          extras: current.extras,
        }
      : null,
    innings: innings.map((inn) => ({
      number: inn.number,
      batting: inn.batting,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: inn.overs,
      runRate: inn.runRate,
      topScorer: topScorer(inn),
      topBowler: topBowler(inn),
    })),
    lastBall: balls[balls.length - 1] || null,
  };
}

function deterministicAnswer(question, facts) {
  const q = question.toLowerCase();
  if (!facts.current) return "The match has not started yet, so there is no score to report.";

  if (/top scorer|most runs|highest run/.test(q)) {
    const inn = facts.innings[facts.innings.length - 1];
    const top = inn?.topScorer;
    if (!top) return "No batter has faced a ball yet.";
    return `${top.name} is the top scorer with ${top.runs} runs from ${top.balls} balls.`;
  }
  if (/top bowler|most wickets|best bowling/.test(q)) {
    const inn = facts.innings[facts.innings.length - 1];
    const top = inn?.topBowler;
    if (!top) return "No bowler has bowled yet.";
    return `${top.name} is the top bowler with ${top.wickets} wickets and ${top.runs} runs conceded.`;
  }
  if (/run rate|crr/.test(q)) {
    return `The current run rate is ${facts.current.runRate}.`;
  }
  if (/score|how many runs|wickets/.test(q) && !/predict/.test(q)) {
    return `${facts.current.batting} are ${facts.current.runs}/${facts.current.wickets} after ${facts.current.overs} overs.`;
  }
  if (/last ball|latest ball|what happened/.test(q)) {
    const ball = facts.lastBall;
    if (!ball) return "No ball has been bowled yet.";
    return `Ball ${ball.seq}: ${ball.batter} faced ${ball.bowler}, ${ball.runs} runs${ball.wicket ? ", wicket" : ""}.`;
  }
  if (/who won|result/.test(q)) {
    return facts.result || "The match is still live, so there is no result yet.";
  }
  if (/extras/.test(q)) {
    return `Extras in this innings: ${facts.current.extras}.`;
  }
  return null;
}

export async function askMatch(matchId, question) {
  const q = String(question || "").trim();
  if (!q) {
    const error = new Error("question is required");
    error.status = 400;
    throw error;
  }
  const facts = matchFacts(matchId);
  if (!facts) {
    const error = new Error("Match not found");
    error.status = 404;
    throw error;
  }

  const unsupported =
    /weather|salary|ticket|yesterday|ipl 20|world cup winner|who will win|predict the future|betting odds/i.test(q);
  if (unsupported) {
    return {
      answer: "I can only answer from this match's stored ball-by-ball data, and that question is outside those facts.",
      source: "refusal",
    };
  }

  const local = deterministicAnswer(q, facts);
  const llm = await callGemini(
    `You are Krikbuzz Ask, a Gemini cricket assistant. Answer in one or two short sentences using ONLY this JSON fact sheet. If the fact sheet cannot answer, say you can only answer from stored match data. Never invent a number, player, or event.\nFACTS:\n${JSON.stringify(facts)}\nQUESTION: ${q}`,
  );
  if (llm && verifyGrounded(llm, facts)) return { answer: llm, source: "gemini" };
  if (local) return { answer: local, source: "data" };
  return {
    answer: "I can only answer from stored match data, and I cannot answer that question from the current scorecard.",
    source: "refusal",
  };
}

export async function inningsSummary(matchId) {
  const facts = matchFacts(matchId);
  if (!facts?.innings?.length) return null;
  const last = facts.innings[facts.innings.length - 1];
  const highlights = [
    `${last.batting} finished on ${last.runs}/${last.wickets} in ${last.overs} overs.`,
    last.topScorer ? `${last.topScorer.name} top-scored with ${last.topScorer.runs}.` : "No batting highlight yet.",
    last.topBowler ? `${last.topBowler.name} took ${last.topBowler.wickets} wickets.` : "No bowling highlight yet.",
  ];
  return { title: `${last.batting} innings`, highlights };
}
