import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { api, clearSession, getUser, setSession } from "./api.js";
import { hindiCommentary, speakHindi } from "./commentary.js";

const MATCH_ID = "demo";
const TEAMS = {
  India: { short: "IND", colors: "india" },
  Australia: { short: "AUS", colors: "australia" },
};
const XIS = {
  India: ["Rohit Sharma", "Shubman Gill", "Virat Kohli", "Suryakumar Yadav", "Rishabh Pant", "Hardik Pandya", "Ravindra Jadeja", "Axar Patel", "Kuldeep Yadav", "Jasprit Bumrah", "Mohammed Siraj"],
  Australia: ["Travis Head", "David Warner", "Mitchell Marsh", "Steve Smith", "Glenn Maxwell", "Marcus Stoinis", "Cameron Green", "Pat Cummins", "Mitchell Starc", "Adam Zampa", "Josh Hazlewood"],
};

function emptyBatter(name) {
  return { name, runs: 0, balls: 0, fours: 0, sixes: 0, out: false };
}

function useAuth() {
  const [user, setUser] = useState(getUser());
  return {
    user,
    login(token, nextUser) {
      setSession(token, nextUser);
      setUser(nextUser);
    },
    logout() {
      clearSession();
      setUser(null);
    },
  };
}

function Icon({ name }) {
  const paths = {
    live: "M4 12h3l2-6 4 12 2-6h5",
    predict: "M5 19V9m7 10V5m7 14v-7",
    chat: "M5 6h14v9H8l-3 3V6z",
    ask: "M12 4a7 7 0 0 1 7 7c0 4-3 6-7 8-4-2-7-4-7-8a7 7 0 0 1 7-7zm0 5v3m0 3h.01",
    board: "M7 20V10m5 10V4m5 16v-7",
    bell: "M6 16h12l-1.2-2.2A6 6 0 0 0 16 9a4 4 0 1 0-8 0 6 6 0 0 0-.8 4.8L6 16zm4 2a2 2 0 0 0 4 0",
    help: "M12 17h.01M9.1 9a3 3 0 1 1 4.4 2.6c-.8.5-1.5 1.1-1.5 2.4",
    share: "M12 4v10m0-10l-3.5 3.5M12 4l3.5 3.5M6 12v6h12v-6",
    dim: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 0v16",
    spark: "M12 3l1.2 4.2L17.5 8.5 13.2 9.8 12 14l-1.2-4.2L6.5 8.5l4.3-1.3L12 3zm6 9l.7 2.3L21 15l-2.3.7L18 18l-.7-2.3L15 15l2.3-.7L18 12z",
  };
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}

const BG_CLIPS = ["/bg-drive.mp4", "/bg-bowl.mp4", "/bg-field.mp4", "/bg-six.mp4", "/bg-crowd.mp4"];

function shuffleClips(list) {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function StadiumBackground({ dim, paused }) {
  const playlist = useMemo(() => shuffleClips(BG_CLIPS), []);
  const [index, setIndex] = useState(0);
  const [active, setActive] = useState(0);
  const videoA = useRef(null);
  const videoB = useRef(null);
  const indexRef = useRef(0);
  const activeRef = useRef(0);

  const playClip = (slot, clipIndex) => {
    const video = slot === 0 ? videoA.current : videoB.current;
    if (!video) return;
    video.src = playlist[clipIndex];
    video.currentTime = 0;
    video.play().catch(() => {});
  };

  useEffect(() => {
    if (paused) return undefined;
    playClip(0, 0);
    playClip(1, 1 % playlist.length);
    return undefined;
  }, [playlist, paused]);

  useEffect(() => {
    if (paused) return undefined;
    const timer = window.setInterval(() => {
      const nextIndex = (indexRef.current + 1) % playlist.length;
      const nextSlot = 1 - activeRef.current;
      playClip(nextSlot, nextIndex);
      indexRef.current = nextIndex;
      activeRef.current = nextSlot;
      setIndex(nextIndex);
      setActive(nextSlot);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [playlist, paused]);

  return (
    <div className="stadium" aria-hidden="true">
      <video ref={videoA} className={`stadium-video ${active === 0 ? "on" : ""}`} muted playsInline preload="none" poster="/logo.jpg" />
      <video ref={videoB} className={`stadium-video ${active === 1 ? "on" : ""}`} muted playsInline preload="none" poster="/logo.jpg" />
      <div className="stadium-shade" style={{ background: `rgba(10, 10, 12, ${dim})` }} />
      <div className="clip-dots">
        {playlist.map((clip, clipIndex) => (
          <span key={clip} className={clipIndex === index ? "on" : ""} />
        ))}
      </div>
    </div>
  );
}

function Splash({ onDone }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 2200);
    return () => window.clearTimeout(timer);
  }, [onDone]);

  return (
    <div className="splash" role="dialog" aria-label="Krikbuzz intro">
      <video className="splash-video" src="/splash-smash.mp4" autoPlay muted playsInline preload="metadata" />
      <div className="splash-shade" />
      <img className="splash-logo" src="/logo.jpg" alt="Krikbuzz Live" />
      <p className="splash-tag">LIVE MATCH CENTRE</p>
      <button className="splash-skip" onClick={onDone}>
        Skip
      </button>
    </div>
  );
}

function ReactionBurst({ reaction }) {
  if (!reaction) return null;
  return (
    <div className={`reaction reaction-${reaction.kind}`} role="status">
      <div className="reaction-emoji" aria-hidden="true">
        {reaction.emoji}
      </div>
      <strong>{reaction.title}</strong>
      <span>{reaction.detail}</span>
    </div>
  );
}

function Topbar({ user, onLogout, support, onSupport, onHelp, dim, onDim }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    function close(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false);
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <header className="topbar">
      <Link className="brand" to="/">
        <img src="/logo.jpg" alt="Krikbuzz Live logo" />
        <span>
          KRIKBUZZ
          <small>LIVE MATCH CENTRE</small>
        </span>
      </Link>
      <div className="support-switch" role="group" aria-label="Choose the team you support">
        {Object.keys(TEAMS).map((team) => (
          <button
            key={team}
            className={`support-btn ${support === team ? "active" : ""}`}
            onClick={() => onSupport(team)}
          >
            {TEAMS[team].short}
          </button>
        ))}
      </div>
      <div className="top-actions">
        <button
          className="icon-btn"
          onClick={onDim}
          aria-label={`Video dim ${Math.round(dim * 100)} percent`}
          title={`Video dim ${Math.round(dim * 100)}%`}
        >
          <Icon name="dim" />
        </button>
        <button className="icon-btn" onClick={onHelp} aria-label="Open Krikbuzz Help">
          <Icon name="help" />
        </button>
        {user ? (
          <div className="profile" ref={menuRef}>
            <button
              className="avatar"
              onClick={() => setMenuOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={`${user.name} profile menu`}
            >
              {user.name.slice(0, 1).toUpperCase()}
            </button>
            {menuOpen && (
              <div className="profile-menu" role="menu">
                <div className="profile-name">{user.name}</div>
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                >
                  Log out
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <Link className="ghost" to="/login">
              Sign in
            </Link>
            <Link className="primary" to="/signup">
              Join
            </Link>
          </>
        )}
      </div>
    </header>
  );
}

function AuthPage({ mode, onLogin }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [store, setStore] = useState(null);

  useEffect(() => {
    api("/api/auth/status")
      .then(setStore)
      .catch(() => setStore(null));
  }, []);

  async function submit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const path = mode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const body =
        mode === "signup"
          ? { name: form.name.trim(), email: form.email.trim(), password: form.password }
          : { email: form.email.trim(), password: form.password };
      const data = await api(path, { method: "POST", body: JSON.stringify(body) });
      onLogin(data.token, data.user);
      navigate("/");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page">
      <form className="card auth-wrap form" onSubmit={submit}>
        <img className="auth-logo" src="/logo.jpg" alt="" />
        <h1>{mode === "signup" ? "Create account" : "Sign in"}</h1>
        <p className="muted">Watch free. Sign in to predict, chat, and cheer your team.</p>
        {store?.provider === "firestore" && <p className="auth-note">Accounts are saved in Firestore.</p>}
        {mode === "signup" && (
          <input required maxLength={40} placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Name" />
        )}
        <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} aria-label="Email" autoComplete="email" />
        <input required type="password" minLength={6} placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} aria-label="Password" autoComplete={mode === "signup" ? "new-password" : "current-password"} />
        {error && <div className="banner error">{error}</div>}
        <button className="primary" disabled={loading}>
          {loading ? "Please wait..." : mode === "signup" ? "Create fan account" : "Sign in"}
        </button>
        <p className="muted auth-switch">
          {mode === "signup" ? (
            <>
              Already have an account? <Link to="/login">Sign in</Link>
            </>
          ) : (
            <>
              New here? <Link to="/signup">Create account</Link>
            </>
          )}
        </p>
      </form>
    </main>
  );
}

function outcomeKind(ball) {
  if (ball.wicket) return "wicket";
  if (ball.extraType === "wide" || ball.extraType === "noball") return "extra";
  if (ball.batRuns === 6 || ball.runs === 6) return "six";
  if (ball.batRuns === 4 || ball.runs === 4) return "four";
  if (!ball.runs) return "dot";
  return "run";
}

function ballClass(ball) {
  return `ball-pip ${outcomeKind(ball)}`;
}

function ballLabel(ball) {
  if (ball.wicket) return "W";
  if (ball.extraType === "wide") return "Wd";
  if (ball.extraType === "noball") return "Nb";
  return String(ball.runs);
}

function compactNote(ball) {
  const kind = outcomeKind(ball);
  const cleaned = String(ball.commentary || "")
    .replace(/\s+/g, " ")
    .replace(/\bScore\s+\d+\s*\/\s*\d+\.?/gi, "")
    .replace(/\b[\w.'-]+(?:\s+[\w.'-]+)?\s+keeps\s+.+?\s+quiet\.?/gi, "")
    .replace(/\bDot ball\.?/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s.]+|[\s.]+$/g, "")
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  const templateLike =
    !cleaned ||
    cleaned.includes(ball.batter) ||
    cleaned.includes(ball.bowler) ||
    /^(FOUR|SIX|Wide|No-ball)\b/i.test(cleaned) ||
    /\btakes\s+\d+\s+off\b/i.test(cleaned);

  if (!templateLike && words.length >= 3 && words.length <= 5) return cleaned;
  if (ball.wicket) return `${ball.wicketType || "Wicket"}`;
  if (ball.extraType === "wide") return "Wide down the side";
  if (ball.extraType === "noball") return "No-ball, free hit";
  if (ball.extraType === "bye") return "Bye, batters run";
  if (kind === "six") return "Into the stands";
  if (kind === "four") return "Finds the fence";
  if (kind === "dot") return "No run scored";
  if (Number(ball.runs) === 1) return "Pushed for one";
  if (Number(ball.runs) === 2) return "Worked for two";
  if (Number(ball.runs) === 3) return "Driven for three";
  return "Runs added";
}

function oversLabel(legalBalls) {
  const balls = Math.max(0, Number(legalBalls) || 0);
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function inningsBalls(balls, innings) {
  return balls.filter((ball) => ball.innings === innings);
}

function buildLiveCard(balls, inningsNo, battingTeam) {
  const list = inningsBalls(balls, inningsNo);
  const xi = XIS[battingTeam] || [];
  const batting = {};
  const bowling = {};
  if (xi[0]) batting[xi[0]] = emptyBatter(xi[0]);
  if (xi[1]) batting[xi[1]] = emptyBatter(xi[1]);
  let striker = xi[0] || null;
  let nonStriker = xi[1] || null;
  let nextBatter = 2;
  let legalInOver = 0;
  let partnershipRuns = 0;
  let partnershipBalls = 0;

  for (const ball of list) {
    if (!batting[ball.batter]) batting[ball.batter] = emptyBatter(ball.batter);
    if (!bowling[ball.bowler]) bowling[ball.bowler] = { name: ball.bowler, balls: 0, runs: 0, wickets: 0, maidens: 0, overRuns: {} };
    const bat = batting[ball.batter];
    const bowl = bowling[ball.bowler];
    striker = ball.batter;
    if (!nonStriker) {
      nonStriker = Object.keys(batting).find((name) => name !== striker && !batting[name].out) || null;
    }

    const extraType = ball.extraType || null;
    const batRuns = Number(ball.batRuns) || 0;
    const totalRuns = Number(ball.runs) || 0;
    if (ball.legal) {
      bat.balls += 1;
      bowl.balls += 1;
      legalInOver += 1;
      partnershipBalls += 1;
    }
    if (extraType !== "bye" && extraType !== "legbye") bat.runs += batRuns;
    bowl.runs += extraType === "bye" || extraType === "legbye" ? 0 : totalRuns;
    if (batRuns === 4) bat.fours += 1;
    if (batRuns === 6) bat.sixes += 1;
    bowl.overRuns[ball.over] = (bowl.overRuns[ball.over] || 0) + (extraType === "bye" || extraType === "legbye" ? 0 : totalRuns);
    partnershipRuns += totalRuns;

    if (ball.wicket) {
      bat.out = true;
      if (extraType !== "noball") bowl.wickets += 1;
      partnershipRuns = 0;
      partnershipBalls = 0;
      const incoming = xi[nextBatter];
      nextBatter += 1;
      if (incoming) {
        batting[incoming] = batting[incoming] || emptyBatter(incoming);
        striker = incoming;
      } else {
        striker = null;
      }
    } else if (batRuns % 2 === 1 && nonStriker) {
      const swap = striker;
      striker = nonStriker;
      nonStriker = swap;
    }

    if (ball.legal && legalInOver >= 6) {
      if ((bowl.overRuns[ball.over] || 0) === 0 && list.filter((item) => item.bowler === ball.bowler && item.over === ball.over && item.legal).length >= 6) {
        bowl.maidens += 1;
      }
      legalInOver = 0;
      if (striker && nonStriker) {
        const swap = striker;
        striker = nonStriker;
        nonStriker = swap;
      }
    }
  }

  const notOut = Object.values(batting).filter((player) => !player.out);
  if (!striker) striker = notOut.find((player) => player.name !== nonStriker)?.name || notOut[0]?.name || null;
  if (!nonStriker) nonStriker = notOut.find((player) => player.name !== striker)?.name || null;

  return {
    batting: Object.values(batting).map((player) => ({ ...player, onStrike: player.name === striker })),
    bowling: Object.values(bowling).map((player) => ({
      ...player,
      overs: oversLabel(player.balls),
    })),
    striker: batting[striker] || null,
    nonStriker: batting[nonStriker] || null,
    bowler: list.length
      ? { ...bowling[list[list.length - 1].bowler], overs: oversLabel(bowling[list[list.length - 1].bowler].balls) }
      : null,
    partnershipRuns,
    partnershipBalls,
    fours: Object.values(batting).reduce((sum, player) => sum + player.fours, 0),
    sixes: Object.values(batting).reduce((sum, player) => sum + player.sixes, 0),
  };
}

function lastFiveOvers(balls, inningsNo) {
  const list = inningsBalls(balls, inningsNo);
  if (!list.length) return [];
  const lastOver = list[list.length - 1].over;
  const start = Math.max(1, lastOver - 4);
  return Array.from({ length: lastOver - start + 1 }, (_, index) => {
    const over = start + index;
    const runs = list.filter((ball) => ball.over === over).reduce((sum, ball) => sum + ball.runs, 0);
    return { over, runs };
  });
}

function winProbability(match, balls, liveScore) {
  const first = inningsBalls(balls, 1);
  const firstRuns = first.length ? first[first.length - 1].score?.runs || 0 : match.innings?.[0]?.runs || 0;
  const battingIsIndia = liveScore.batting === "India";
  let battingChance = 50;

  if ((liveScore.innings || 1) % 2 === 1) {
    const projected = (Number(liveScore.runRate) || 0) * 20;
    battingChance = 50 + (projected - 160) * 0.35 - (Number(liveScore.wickets) || 0) * 3.2;
  } else {
    const target = firstRuns + 1;
    const needed = Math.max(0, target - (Number(liveScore.runs) || 0));
    const ballsLeft = Math.max(0, 120 - (Number(liveScore.legalBalls) || 0));
    if (needed <= 0) battingChance = 99;
    else if (ballsLeft <= 0) battingChance = 1;
    else {
      const rrr = (needed / ballsLeft) * 6;
      battingChance = 52 + ((Number(liveScore.runRate) || 0) - rrr) * 7 + (10 - (Number(liveScore.wickets) || 0)) * 1.6 - needed * 0.15;
    }
  }

  battingChance = Math.max(4, Math.min(96, Math.round(battingChance)));
  return {
    india: battingIsIndia ? battingChance : 100 - battingChance,
    australia: battingIsIndia ? 100 - battingChance : battingChance,
    note:
      (liveScore.innings || 1) % 2 === 0
        ? `Need ${Math.max(0, firstRuns + 1 - liveScore.runs)} from ${Math.max(0, 120 - (liveScore.legalBalls || 0))} balls`
        : `Projected ${Math.round((Number(liveScore.runRate) || 0) * 20)} · CRR ${liveScore.runRate}`,
  };
}

function flashWicket() {
  try {
    navigator.vibrate?.(60);
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 740;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch {
    // Ignore blocked audio or vibration.
  }
}

function MatchCentre({ user, support }) {
  const [tab, setTab] = useState("live");
  const [feedOpen, setFeedOpen] = useState(false);
  const [feedMode, setFeedMode] = useState("latest");
  const [matchView, setMatchView] = useState("commentary");
  const [askOpen, setAskOpen] = useState(false);
  const [wicketFlash, setWicketFlash] = useState(false);
  const [voiceOn, setVoiceOn] = useState(() => localStorage.getItem("kb_voice") === "1");
  const [reaction, setReaction] = useState(null);
  const reactionTimer = useRef(null);
  const reactionRef = useRef(null);
  const lastResult = useRef("");
  reactionRef.current = reaction;
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [chat, setChat] = useState([]);
  const [board, setBoard] = useState([]);
  const [mine, setMine] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");
  const [offline, setOffline] = useState(!navigator.onLine);
  const [alertsOn, setAlertsOn] = useState(typeof Notification !== "undefined" && Notification.permission === "granted");
  const lastSeq = useRef(Number(localStorage.getItem("kb_last_seq_demo") || 0));
  const bootReady = useRef(false);
  const seen = useRef(new Set());
  const alertsRef = useRef(alertsOn);
  alertsRef.current = alertsOn;

  async function refreshMatch() {
    const data = await api(`/api/matches/${MATCH_ID}`);
    setMatch(data.match);
    localStorage.setItem("kb_scorecard_demo", JSON.stringify(data.match));
  }

  async function refreshBoard() {
    const data = await api(`/api/matches/${MATCH_ID}/leaderboard`);
    setBoard(data.leaderboard || []);
  }

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const cached = localStorage.getItem("kb_scorecard_demo");
        if (cached) setMatch(JSON.parse(cached));
        const data = await api(`/api/matches/${MATCH_ID}`);
        if (cancelled) return;
        setMatch(data.match);
        localStorage.setItem("kb_scorecard_demo", JSON.stringify(data.match));
        const currentCycle = data.match.cycle;
        const [replay, history, boardData, preds] = await Promise.all([
          api(`/api/matches/${MATCH_ID}/balls?since=0&cycle=${currentCycle}`),
          api(`/api/matches/${MATCH_ID}/chat?since=0`),
          api(`/api/matches/${MATCH_ID}/leaderboard`),
          user
            ? api(`/api/matches/${MATCH_ID}/predictions/me`).catch(() => ({ predictions: [] }))
            : Promise.resolve({ predictions: [] }),
        ]);
        if (cancelled) return;
        const currentBalls = replay.balls.filter((ball) => ball.cycle === currentCycle);
        setBalls(currentBalls);
        currentBalls.forEach((ball) => seen.current.add(ball.seq));
        if (currentBalls.length) lastSeq.current = currentBalls[currentBalls.length - 1].seq;
        else if (data.match.lastSeq) lastSeq.current = data.match.lastSeq;
        setChat(history.messages || []);
        setBoard(boardData.leaderboard || []);
        setMine(preds.predictions || []);
        setStatus("ready");
      } catch (err) {
        const cached = localStorage.getItem("kb_scorecard_demo");
        if (cached) {
          setMatch(JSON.parse(cached));
          setStatus("ready");
          setBanner("Showing last saved scorecard. Live updates will resume when you are back online.");
        } else {
          setStatus("error");
          setError(err.message);
        }
      } finally {
        bootReady.current = true;
      }
    }
    boot();
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    let socket;
    let closed = false;
    let retry;

    function connect() {
      if (!bootReady.current) {
        retry = setTimeout(connect, 40);
        return;
      }
      const proto = location.protocol === "https:" ? "wss" : "ws";
      const since = lastSeq.current || 0;
      socket = new WebSocket(`${proto}://${location.host}/ws?matchId=${MATCH_ID}&since=${since}`);
      let missed = [];

      socket.onmessage = (event) => {
        const payload = JSON.parse(event.data);
        if (payload.type === "ball") {
          if (seen.current.has(payload.seq)) return;
          seen.current.add(payload.seq);
          lastSeq.current = payload.seq;
          localStorage.setItem("kb_last_seq_demo", String(payload.seq));
          missed.push(payload);
          setBalls((prev) => {
            const next = payload.cycle !== prev[0]?.cycle && prev.length ? [payload] : [...prev.filter((b) => b.cycle === payload.cycle), payload];
            return next;
          });
          setMatch((prev) =>
            prev
              ? { ...prev, lastSeq: payload.seq, cycle: payload.cycle, score: { ...prev.score, ...payload.score, innings: payload.innings } }
              : prev,
          );
          if (payload.wicket && Notification.permission === "granted") {
            new Notification("Wicket", { body: `${payload.batter} is out. ${payload.score.runs}/${payload.score.wickets}` });
          }
          if (payload.wicket && alertsRef.current) {
            setWicketFlash(true);
            flashWicket();
            window.setTimeout(() => setWicketFlash(false), 700);
          }
          if (localStorage.getItem("kb_voice") === "1") speakHindi(hindiCommentary(payload));
          if (payload.wicket) {
            showReaction({
              kind: "wicket",
              emoji: "😢",
              title: "Wicket!",
              detail: `${payload.batter} is ${payload.wicketType || "out"}`,
            });
          } else if (payload.batRuns === 6 || payload.runs === 6) {
            showReaction({ kind: "six", emoji: "🔥", title: "SIX!", detail: `${payload.batter} launches it` });
          } else if (payload.batRuns === 4 || payload.runs === 4) {
            showReaction({ kind: "four", emoji: "💥", title: "FOUR!", detail: `${payload.batter} finds the fence` });
          }
        }
        if (payload.type === "synced") {
          if (missed.length && since > 0) {
            const runs = missed.reduce((sum, ball) => sum + ball.runs, 0);
            const wickets = missed.filter((ball) => ball.wicket).length;
            setBanner(`Caught up: ${missed.length} balls, ${runs} runs, ${wickets} wickets since you left.`);
          }
          missed = [];
          refreshMatch().catch(() => {});
        }
        if (payload.type === "commentary") {
          setBalls((prev) => prev.map((ball) => (ball.seq === payload.seq ? { ...ball, commentary: payload.text } : ball)));
        }
        if (payload.type === "chat") {
          setChat((prev) => (prev.some((msg) => msg.id === payload.message.id) ? prev : [...prev, payload.message]));
        }
        if (payload.type === "leaderboard" || payload.type === "cycle" || payload.type === "result") {
          refreshBoard().catch(() => {});
          refreshMatch().catch(() => {});
          if (payload.type === "cycle") {
            setBalls([]);
            seen.current = new Set();
            lastResult.current = "";
          }
        }
      };

      socket.onclose = () => {
        if (!closed) retry = setTimeout(connect, 800);
      };
    }

    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      socket?.close();
    };
  }, []);

  const latestBall = balls[balls.length - 1] || null;
  const liveScore = latestBall?.score
    ? { ...match?.score, ...latestBall.score, batting: latestBall.score.batting || match?.score?.batting }
    : match?.score;

  const currentOverBalls = useMemo(() => {
    if (!balls.length) return [];
    const last = balls[balls.length - 1];
    return balls.filter((ball) => ball.innings === last.innings && ball.over === last.over);
  }, [balls]);

  const overRuns = currentOverBalls.reduce((sum, ball) => sum + ball.runs, 0);
  const supportingBatting = liveScore?.batting === support;
  const currentInnings = latestBall?.innings || match?.score?.innings || 1;
  const liveBalls = balls.filter((ball) => ball.innings === currentInnings);
  const battingTeam = liveScore?.batting || match?.score?.batting;
  const liveCard = useMemo(() => buildLiveCard(balls, currentInnings, battingTeam), [balls, currentInnings, battingTeam]);
  const recentOvers = useMemo(() => lastFiveOvers(balls, currentInnings), [balls, currentInnings]);
  const probability = match && liveScore ? winProbability(match, balls, liveScore) : { india: 50, australia: 50, note: "" };
  const projected = Math.round((Number(liveScore?.runRate) || 0) * 20);

  async function enableAlerts() {
    if (alertsOn) {
      setAlertsOn(false);
      return;
    }
    const permission = await Notification.requestPermission();
    setAlertsOn(permission === "granted");
  }

  function showReaction(next) {
    if ((next.kind === "four" || next.kind === "six") && reactionRef.current?.kind === "wicket") return;
    setReaction(next);
    window.clearTimeout(reactionTimer.current);
    reactionTimer.current = window.setTimeout(() => setReaction(null), next.kind === "win" || next.kind === "result" ? 6000 : next.kind === "wicket" ? 5000 : 2600);
  }

  useEffect(() => {
    if (!match?.result || match.result === lastResult.current) return;
    lastResult.current = match.result;
    const won = match.result.startsWith(`${support} won`);
    showReaction({
      kind: won ? "win" : "result",
      emoji: won ? "🥳" : "🏏",
      title: won ? "Your team won!" : "Match over",
      detail: match.result,
    });
  }, [match?.result, support]);

  useEffect(() => () => window.clearTimeout(reactionTimer.current), []);

  async function shareScore() {
    const text = `${match.title}\n${liveScore.batting} ${liveScore.runs}/${liveScore.wickets} (${liveScore.overs} ov)\nCRR ${liveScore.runRate}`;
    try {
      if (navigator.share) await navigator.share({ title: "Krikbuzz Live", text });
      else {
        await navigator.clipboard.writeText(text);
        setBanner("Live score copied.");
      }
    } catch {
      setBanner("Could not share the score.");
    }
  }

  if (status === "loading" && !match) return <main className="page"><div className="card empty">Loading live match...</div></main>;
  if (status === "error") return <main className="page"><div className="banner error">{error || "Could not load the match."}</div></main>;
  if (!match) return <main className="page"><div className="empty">No live match right now.</div></main>;

  return (
    <main className={`page ${wicketFlash ? "wicket-flash" : ""} ${reaction ? `react-${reaction.kind}` : ""}`}>
      <ReactionBurst reaction={reaction} />
      {offline && <div className="banner">You are offline. Showing the last saved scorecard.</div>}
      {banner && <div className="banner">{banner}</div>}
      {match.result && <div className="banner result-banner">{match.result}</div>}

      <section className="scoreboard" aria-live="polite">
        <div className="hero-top">
          <p className="support-line">
            You support {support}
            {supportingBatting ? " · your team is batting" : " · your team is bowling"}
          </p>
          <div className="hero-tools">
            <span className={`live-pill ${match.status === "live" ? "pulse" : ""}`}>
              {match.status === "live" ? "LIVE" : match.status.toUpperCase()}
            </span>
            <button className="icon-btn" onClick={shareScore} aria-label="Share score" title="Share score">
              <Icon name="share" />
            </button>
            <button
              className={`icon-btn bell ${alertsOn ? "on" : ""}`}
              onClick={enableAlerts}
              aria-label="Enable wicket alerts"
              title="Enable wicket alerts"
            >
              <Icon name="bell" />
            </button>
          </div>
        </div>
        <h1>{match.title}</h1>
        <div className="score-row">
          <div>
            <div className="muted">{liveScore.batting} batting</div>
            <div className="score-main" key={`${liveScore.runs}-${liveScore.wickets}`}>
              {liveScore.runs}/{liveScore.wickets}
            </div>
          </div>
          <div className="score-side">
            <div>Overs {liveScore.overs}</div>
            <div>CRR {liveScore.runRate}</div>
            {match.score.target != null && (
              <div className="muted">
                Need {match.score.needed} from {match.score.remainingBalls} balls
              </div>
            )}
          </div>
        </div>
        <div className="over-strip" aria-label="This over">
          {currentOverBalls.map((ball) => (
            <span key={ball.seq} className={ballClass(ball)}>
              {ballLabel(ball)}
            </span>
          ))}
        </div>
        <div className="live-strip">
          <div>
            <div className="strip-label">Batters</div>
            <div>
              {liveCard.striker ? `${liveCard.striker.name}* ${liveCard.striker.runs} (${liveCard.striker.balls})` : "Waiting"}
            </div>
            <div className="muted">
              {liveCard.nonStriker ? `${liveCard.nonStriker.name} ${liveCard.nonStriker.runs} (${liveCard.nonStriker.balls})` : "New batter"}
            </div>
          </div>
          <div>
            <div className="strip-label">Bowler</div>
            <div>
              {liveCard.bowler
                ? `${liveCard.bowler.name} ${liveCard.bowler.overs}-${liveCard.bowler.maidens}-${liveCard.bowler.runs}-${liveCard.bowler.wickets}`
                : "Waiting"}
            </div>
            <div className="muted">
              P'ship {liveCard.partnershipRuns} ({liveCard.partnershipBalls}) · Proj {projected}
            </div>
          </div>
        </div>
      </section>

      {latestBall && (
        <section className="hindi-call" aria-live="polite">
          <div className="hindi-call-head">
            <span>सिद्धू स्टाइल · हिंदी कमेंट्री</span>
            <button
              className={`chip ${voiceOn ? "active" : ""}`}
              onClick={() => {
                const next = !voiceOn;
                setVoiceOn(next);
                localStorage.setItem("kb_voice", next ? "1" : "0");
                if (next) speakHindi(hindiCommentary(latestBall));
                else window.speechSynthesis?.cancel();
              }}
            >
              {voiceOn ? "सिद्धू चालू" : "सिद्धू आवाज़"}
            </button>
          </div>
          <p key={latestBall.seq}>{hindiCommentary(latestBall)}</p>
          {liveBalls.slice(-3, -1).reverse().map((ball) => (
            <small key={ball.seq}>{hindiCommentary(ball)}</small>
          ))}
        </section>
      )}

      {tab === "live" && (
        <MatchHub
          view={matchView}
          onView={setMatchView}
          balls={liveBalls}
          card={liveCard}
          recentOvers={recentOvers}
          probability={probability}
          feedOpen={feedOpen}
          feedMode={feedMode}
          onToggleFeed={() => setFeedOpen((open) => !open)}
          onFeedMode={setFeedMode}
        />
      )}
      {tab === "predict" && <PredictPanel user={user} match={match} mine={mine} setMine={setMine} overRuns={overRuns} />}
      {tab === "chat" && <ChatPanel user={user} chat={chat} support={support} />}
      {tab === "board" && <BoardPanel board={board} />}

      {askOpen && (
        <div className="ask-sheet">
          <AskPanel onClose={() => setAskOpen(false)} />
        </div>
      )}
      <button
        className={`ask-fab ${askOpen ? "on" : ""}`}
        onClick={() => setAskOpen((open) => !open)}
        aria-label={askOpen ? "Close Ask AI" : "Open Ask AI"}
        title="Ask AI"
      >
        <Icon name="spark" />
        <span>Ask AI</span>
      </button>

      <nav className="tabs" aria-label="Match sections">
        {[
          ["live", "Live", "live"],
          ["predict", "Predict", "predict"],
          ["chat", "Chat", "chat"],
          ["board", "Board", "board"],
        ].map(([id, label, icon, hint]) => (
          <button
            key={id}
            className={`tab ${tab === id ? "active" : ""}`}
            onClick={() => {
              setTab(id);
              setFeedOpen(false);
            }}
          >
            <Icon name={icon} />
            <span>{label}</span>
            {hint && <small>{hint}</small>}
          </button>
        ))}
      </nav>
    </main>
  );
}

function LiveFeed({ balls, mode }) {
  const rows = balls.slice().reverse();
  const visible = mode === "full" ? rows : rows.slice(0, 3);
  if (!balls.length) return <div className="empty">Waiting for the first ball...</div>;
  return (
    <div className={`feed ${mode === "full" ? "full" : ""}`}>
      {visible.map((ball) => (
        <article key={ball.seq} className="feed-item">
          <span className={`outcome ${outcomeKind(ball)}`}>{ballLabel(ball)}</span>
          <span className="over-badge">{ball.score?.overs || `${ball.over}.${ball.ball}`}</span>
          <strong>
            {ball.batter} vs {ball.bowler}
          </strong>
          <span className="feed-note">{hindiCommentary(ball)}</span>
        </article>
      ))}
    </div>
  );
}

function MatchHub({ view, onView, balls, card, recentOvers, probability, feedOpen, feedMode, onToggleFeed, onFeedMode }) {
  const maxOver = Math.max(1, ...recentOvers.map((item) => item.runs));
  return (
    <section className="match-hub">
      <div className="hub-tabs" role="tablist" aria-label="Match views">
        {[
          ["commentary", "Commentary"],
          ["scorecard", "Scorecard"],
          ["win", "Win Prob"],
          ["pitch", "Wagon/Pitch"],
        ].map(([id, label]) => (
          <button key={id} className={`chip ${view === id ? "active" : ""}`} onClick={() => onView(id)}>
            {label}
          </button>
        ))}
      </div>

      {view === "commentary" && (
        <>
          <button className="feed-launch" onClick={onToggleFeed}>
            <span>
              Ball by ball · {balls.length} balls
              <small>{feedOpen ? "Hide live descriptions" : "Open live descriptions"}</small>
            </span>
            <strong>{feedOpen ? "Close" : "Open"}</strong>
          </button>
          {feedOpen && (
            <div className="feed-panel">
              <div className="feed-toolbar">
                <button className={`chip ${feedMode === "latest" ? "active" : ""}`} onClick={() => onFeedMode("latest")}>
                  Latest 3
                </button>
                <button className={`chip ${feedMode === "full" ? "active" : ""}`} onClick={() => onFeedMode("full")}>
                  Full feed
                </button>
              </div>
              <LiveFeed balls={balls} mode={feedMode} />
            </div>
          )}
        </>
      )}

      {view === "scorecard" && (
        <div className="scorecard-grid">
          <div>
            <div className="strip-label">Batting</div>
            {card.batting.map((player) => (
              <div className="score-line" key={player.name}>
                <span>
                  {player.name}
                  {player.onStrike ? "*" : ""}
                </span>
                <b>
                  {player.runs} ({player.balls})
                </b>
              </div>
            ))}
          </div>
          <div>
            <div className="strip-label">Bowling</div>
            {card.bowling.map((player) => (
              <div className="score-line" key={player.name}>
                <span>{player.name}</span>
                <b>
                  {player.overs}-{player.maidens}-{player.runs}-{player.wickets}
                </b>
              </div>
            ))}
          </div>
        </div>
      )}

      {view === "win" && (
        <div className="win-box">
          <div className="win-labels">
            <span>IND {probability.india}%</span>
            <span>AUS {probability.australia}%</span>
          </div>
          <div className="win-bar" aria-label="Win probability">
            <span style={{ width: `${probability.india}%` }} />
          </div>
          <p className="muted">{probability.note}</p>
        </div>
      )}

      {view === "pitch" && (
        <div className="pitch-box">
          <div className="strip-label">Last 5 overs</div>
          <div className="spark-bars">
            {recentOvers.map((item) => (
              <div key={item.over} className="spark-col">
                <span style={{ height: `${Math.max(8, (item.runs / maxOver) * 56)}px` }} />
                <small>
                  {item.over}:{item.runs}
                </small>
              </div>
            ))}
          </div>
          <div className="boundary-row">
            <span>4s {card.fours}</span>
            <span>6s {card.sixes}</span>
          </div>
        </div>
      )}
    </section>
  );
}

function PredictPanel({ user, match, mine, setMine, overRuns }) {
  const [bucket, setBucket] = useState("6-10");
  const [message, setMessage] = useState("");
  const next = match.nextOver;
  const existing = mine.find((item) => item.innings === next?.innings && item.over === next?.over);
  const lastScored = [...mine].reverse().find((item) => item.points != null);

  async function submit() {
    setMessage("");
    try {
      const saved = await api(`/api/matches/${MATCH_ID}/predictions`, {
        method: "POST",
        body: JSON.stringify({ innings: next.innings, over: next.over, bucket }),
      });
      setMine((prev) => [...prev, { ...saved, points: null }]);
      setMessage("Prediction saved. It locks when the over starts.");
    } catch (err) {
      setMessage(err.message);
    }
  }

  if (!user) return <div className="card empty">Sign in to predict the next over.</div>;
  if (!next) return <div className="card empty">Predictions reopen when the next match cycle starts.</div>;

  return (
    <section className="card form">
      <h2>Predict over {next.over}</h2>
      <p className="muted">{next.locked ? "This over is locked." : "Open until the first ball of the over."} One prediction per over.</p>
      <div className="bucket-row">
        {["0-5", "6-10", "11+"].map((item) => (
          <button key={item} className={`chip bucket ${bucket === item ? "active" : ""}`} onClick={() => setBucket(item)}>
            {item}
          </button>
        ))}
      </div>
      <button className="primary" onClick={submit} disabled={Boolean(existing) || next.locked}>
        {existing ? `Locked in: ${existing.bucket}` : "Save prediction"}
      </button>
      <div className="meta-grid">
        <div className="meta"><span className="muted">This over</span><b>{overRuns} runs</b></div>
        <div className="meta"><span className="muted">Your pick</span><b>{existing?.bucket || lastScored?.bucket || "-"}</b></div>
        <div className="meta"><span className="muted">Last points</span><b>{lastScored?.points ?? "-"}</b></div>
      </div>
      {message && <div className="banner">{message}</div>}
    </section>
  );
}

function ChatPanel({ user, chat, support }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  async function send(event) {
    event.preventDefault();
    setError("");
    try {
      await api(`/api/matches/${MATCH_ID}/chat`, { method: "POST", body: JSON.stringify({ text }) });
      setText("");
    } catch (err) {
      setError(err.status === 429 ? "Slow down: 5 messages per 10 seconds." : err.message);
    }
  }

  return (
    <section className="card">
      <h2>Fan chat · {support} stand</h2>
      {!chat.length && <div className="empty">No messages yet. Start the conversation.</div>}
      {chat.map((msg) => (
        <div className="chat-row" key={msg.id}>
          <strong>{msg.name}</strong>
          <span>{msg.text}</span>
        </div>
      ))}
      {user ? (
        <form className="form" onSubmit={send}>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={280} placeholder={`Cheer ${support}`} aria-label="Chat message" />
          <button className="primary">Send</button>
          {error && <div className="banner error">{error}</div>}
        </form>
      ) : (
        <div className="empty">Sign in to chat.</div>
      )}
    </section>
  );
}

function AskPanel({ onClose }) {
  const [question, setQuestion] = useState("Who is the top scorer?");
  const [answer, setAnswer] = useState("");
  const [source, setSource] = useState("");
  const [error, setError] = useState("");
  const [listening, setListening] = useState(false);
  const [ai, setAi] = useState({ provider: "gemini", ready: false });

  useEffect(() => {
    api("/api/ai/status").then(setAi).catch(() => {});
  }, []);

  async function ask(text = question) {
    setError("");
    try {
      const data = await api(`/api/matches/${MATCH_ID}/ask`, { method: "POST", body: JSON.stringify({ question: text }) });
      setAnswer(data.answer);
      setSource(data.source || "");
    } catch (err) {
      setError(err.message);
    }
  }

  function speak() {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) {
      setError("Voice input is not supported in this browser.");
      return;
    }
    const rec = new Speech();
    rec.lang = "en-IN";
    rec.onresult = (event) => {
      const said = event.results[0][0].transcript;
      setQuestion(said);
      ask(said);
    };
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  }

  return (
    <section className="card form ask-card">
      <div className="ask-head">
        <h2>Ask AI</h2>
        <div className="ask-head-tools">
          <span className={`gemini-pill ${ai.ready ? "on" : ""}`}>{ai.ready ? "Gemini connected" : "Gemini key needed"}</span>
          {onClose && (
            <button className="icon-btn" onClick={onClose} aria-label="Close Ask AI">
              ×
            </button>
          )}
        </div>
      </div>
      <p className="muted">Gemini answers from stored balls only. If a number is not in the match data, the answer is rejected.</p>
      <div className="chip-row">
        {["Who is the top scorer?", "What is the current run rate?", "What is the score?"].map((item) => (
          <button key={item} className="chip" onClick={() => { setQuestion(item); ask(item); }}>
            {item}
          </button>
        ))}
      </div>
      <input value={question} onChange={(e) => setQuestion(e.target.value)} aria-label="Ask the match" />
      <div className="chip-row">
        <button className="primary" onClick={() => ask()}>Ask Gemini</button>
        <button className="ghost" onClick={speak}>{listening ? "Listening..." : "Speak"}</button>
      </div>
      {answer && (
        <div className="banner">
          {answer}
          {source && <small className="source-tag">Source: {source}</small>}
        </div>
      )}
      {error && <div className="banner error">{error}</div>}
    </section>
  );
}

function BoardPanel({ board }) {
  if (!board.length) return <div className="card empty">Leaderboard fills after the first scored over.</div>;
  return (
    <section className="card">
      <h2>Leaderboard</h2>
      {board.map((row) => (
        <div className="leader-row" key={row.userId}>
          <span>#{row.rank} {row.name}</span>
          <strong>{row.points} pts</strong>
        </div>
      ))}
    </section>
  );
}

function HelpBot({ open, onClose }) {
  const [question, setQuestion] = useState("");
  const [log, setLog] = useState([{ role: "bot", text: "Ask me how Krikbuzz works: predictions, chat, reconnecting, accounts." }]);

  async function send(text = question) {
    const q = text.trim();
    if (!q) return;
    setLog((prev) => [...prev, { role: "you", text: q }]);
    setQuestion("");
    try {
      const data = await api("/api/help", { method: "POST", body: JSON.stringify({ question: q }) });
      setLog((prev) => [...prev, { role: "bot", text: data.answer }]);
    } catch (err) {
      setLog((prev) => [...prev, { role: "bot", text: err.message }]);
    }
  }

  if (!open) return null;

  return (
    <aside className="help-panel" aria-label="Krikbuzz Help">
      <div className="help-head">
        <strong>Krikbuzz Help</strong>
        <button className="icon-btn" onClick={onClose} aria-label="Close help">
          ×
        </button>
      </div>
      <p className="muted">App questions only. Match stats live in Ask AI.</p>
      <div className="chip-row">
        {["How do predictions lock?", "Chat rules", "I missed balls"].map((item) => (
          <button key={item} className="chip" onClick={() => send(item)}>{item}</button>
        ))}
      </div>
      <div className="help-log">
        {log.map((item, index) => (
          <div key={index} className={item.role === "bot" ? "muted" : ""}>{item.text}</div>
        ))}
      </div>
      <form className="form" onSubmit={(event) => { event.preventDefault(); send(); }}>
        <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="How do I predict?" aria-label="Help question" />
        <button className="primary">Ask Help</button>
      </form>
    </aside>
  );
}

export default function App() {
  const auth = useAuth();
  const [support, setSupport] = useState(localStorage.getItem("kb_support") || "India");
  const [helpOpen, setHelpOpen] = useState(false);
  const [splash, setSplash] = useState(() => sessionStorage.getItem("kb_splash") !== "1");
  const dims = [0, 0.35, 0.65];
  const [dim, setDim] = useState(() => {
    const raw = localStorage.getItem("kb_dim");
    const saved = raw == null ? NaN : Number(raw);
    return dims.includes(saved) ? saved : 0.35;
  });

  function cycleDim() {
    setDim((current) => {
      const next = dims[(dims.indexOf(current) + 1) % dims.length];
      localStorage.setItem("kb_dim", String(next));
      return next;
    });
  }

  function chooseSupport(team) {
    setSupport(team);
    localStorage.setItem("kb_support", team);
  }

  function finishSplash() {
    sessionStorage.setItem("kb_splash", "1");
    setSplash(false);
  }

  return (
    <div className={`app-shell theme-${support.toLowerCase()}`}>
      {splash && <Splash onDone={finishSplash} />}
      <StadiumBackground dim={dim} paused={splash} />
      <Topbar
        user={auth.user}
        onLogout={auth.logout}
        support={support}
        onSupport={chooseSupport}
        onHelp={() => setHelpOpen((open) => !open)}
        dim={dim}
        onDim={cycleDim}
      />
      <Routes>
        <Route path="/" element={<MatchCentre user={auth.user} support={support} />} />
        <Route path="/login" element={auth.user ? <Navigate to="/" /> : <AuthPage mode="login" onLogin={auth.login} />} />
        <Route path="/signup" element={auth.user ? <Navigate to="/" /> : <AuthPage mode="signup" onLogin={auth.login} />} />
      </Routes>
      <HelpBot open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
