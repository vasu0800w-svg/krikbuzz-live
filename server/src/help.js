const GUIDE = [
  {
    keys: ["predict", "prediction", "bucket", "6-10", "0-5", "11+"],
    answer:
      "Open the Predict tab before an over starts. Choose 0-5, 6-10, or 11+ for the next over. Predictions lock when that over's first ball is bowled. You get 10 points for the right bucket and 3 for an adjacent bucket.",
  },
  {
    keys: ["chat", "blocked", "422", "rate", "abuse", "moderation"],
    answer:
      "Fan chat is on the Chat tab. Sign in to send a message. You can send 5 messages every 10 seconds. Abusive messages are blocked. Match chat is separate from this Help assistant.",
  },
  {
    keys: ["reconnect", "missed", "network", "offline", "catch up", "seq"],
    answer:
      "If your network drops, Krikbuzz stores the last ball sequence you saw and replays every missed ball in order when you reconnect. You should not miss a delivery.",
  },
  {
    keys: ["leaderboard", "points", "rank"],
    answer:
      "The Board tab shows the live prediction leaderboard for the current demo match cycle. Points update after each over is scored.",
  },
  {
    keys: ["login", "sign in", "signup", "sign up", "account", "password"],
    answer:
      "Use Sign in or Join at the top. Watching the live score does not need an account. Predictions and chat do. Public signup creates a fan account and saves it in Firestore when Firebase is configured.",
  },
  {
    keys: ["ask the match", "top scorer", "run rate", "scorecard question"],
    answer:
      "Match statistics such as top scorer or run rate belong in Ask the match. This Help assistant only explains how the website works.",
  },
  {
    keys: ["demo", "simulator", "live match", "every 3"],
    answer:
      "The demo match with id demo stays live. A new ball is bowled about every 2.5 seconds, and the match loops after both innings.",
  },
  {
    keys: ["admin", "simulate"],
    answer:
      "Only an admin account can call the simulate endpoint. Fans cannot bowl balls or pause the demo match.",
  },
  {
    keys: ["voice", "mic", "speak"],
    answer:
      "On Ask the match, tap the mic to speak a question. The answer still comes from stored match data.",
  },
  {
    keys: ["notification", "wicket alert", "pwa", "install"],
    answer:
      "You can enable wicket alerts from the match header. Add Krikbuzz to your home screen to use the offline scorecard cache.",
  },
];

export function answerHelp(question) {
  const q = String(question || "").trim().toLowerCase();
  if (!q) {
    const error = new Error("question is required");
    error.status = 400;
    throw error;
  }
  if (/top scorer|run rate|how many runs|wicket tally|who is batting|score now/.test(q)) {
    return {
      answer: "That is a match-stat question. Open Ask the match for scores and player numbers from stored balls.",
      source: "redirect",
    };
  }
  const hit = GUIDE.find((item) => item.keys.some((key) => q.includes(key)));
  if (hit) return { answer: hit.answer, source: "guide" };
  return {
    answer:
      "I can help with Krikbuzz features: live scores, predictions, chat, Ask the match, reconnecting, and accounts. Try asking how predictions lock or how missed balls are replayed.",
    source: "fallback",
  };
}
