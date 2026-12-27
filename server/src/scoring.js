export const BUCKETS = ["0-5", "6-10", "11+"];

export function oversNotation(legalBalls) {
  const balls = Math.max(0, Number(legalBalls) || 0);
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

export function runRate(runs, legalBalls) {
  const balls = Number(legalBalls) || 0;
  if (balls <= 0) return 0;
  return Number(((Number(runs) || 0) / (balls / 6)).toFixed(2));
}

export function bucketForRuns(runs) {
  const value = Number(runs) || 0;
  if (value <= 5) return "0-5";
  if (value <= 10) return "6-10";
  return "11+";
}

export function predictionPoints(predicted, actual) {
  if (predicted === actual) return 10;
  const a = BUCKETS.indexOf(predicted);
  const b = BUCKETS.indexOf(actual);
  if (a < 0 || b < 0) return 0;
  return Math.abs(a - b) === 1 ? 3 : 0;
}

export function emptyInnings(number, batting, bowling) {
  return {
    number,
    batting,
    bowling,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: 0,
    overs: "0.0",
    runRate: 0,
    battingCard: {},
    bowlingCard: {},
    fallOfWickets: [],
  };
}

export function applyDelivery(innings, delivery) {
  const next = {
    ...innings,
    battingCard: { ...innings.battingCard },
    bowlingCard: { ...innings.bowlingCard },
    fallOfWickets: [...innings.fallOfWickets],
  };

  const batter = delivery.batter;
  const bowler = delivery.bowler;
  if (!next.battingCard[batter]) {
    next.battingCard[batter] = { name: batter, runs: 0, balls: 0, fours: 0, sixes: 0, out: false };
  }
  if (!next.bowlingCard[bowler]) {
    next.bowlingCard[bowler] = { name: bowler, balls: 0, runs: 0, wickets: 0, maidens: 0 };
  }

  const bat = next.battingCard[batter];
  const bowl = next.bowlingCard[bowler];
  const extraType = delivery.extraType || null;
  const legal = Boolean(delivery.legal);
  const totalRuns = Number(delivery.runs) || 0;
  const batRuns = Number(delivery.batRuns) || 0;
  const extras = Number(delivery.extras) || 0;

  next.runs += totalRuns;
  next.extras += extras;

  if (legal) {
    next.legalBalls += 1;
    bat.balls += 1;
    bowl.balls += 1;
  }

  if (extraType === "wide") {
    bowl.runs += totalRuns;
  } else if (extraType === "noball") {
    bowl.runs += totalRuns;
    bat.runs += batRuns;
    if (batRuns === 4) bat.fours += 1;
    if (batRuns === 6) bat.sixes += 1;
  } else if (extraType === "bye" || extraType === "legbye") {
    // byes are not charged to the batter; they are charged to the bowler in some formats.
    // Keep bowler runs unchanged for byes/leg-byes.
  } else {
    bat.runs += batRuns;
    bowl.runs += totalRuns;
    if (batRuns === 4) bat.fours += 1;
    if (batRuns === 6) bat.sixes += 1;
  }

  if (delivery.wicket) {
    next.wickets += 1;
    bat.out = true;
    if (extraType !== "noball") bowl.wickets += 1;
    next.fallOfWickets.push({
      wicket: next.wickets,
      runs: next.runs,
      batter,
      overs: oversNotation(next.legalBalls),
    });
  }

  next.overs = oversNotation(next.legalBalls);
  next.runRate = runRate(next.runs, next.legalBalls);
  return next;
}

export function scoreFromBalls(balls, teams) {
  const inningsMap = new Map();
  for (const ball of balls) {
    const key = ball.innings;
    if (!inningsMap.has(key)) {
      const batting = ball.innings % 2 === 1 ? teams[0] : teams[1];
      const bowling = ball.innings % 2 === 1 ? teams[1] : teams[0];
      inningsMap.set(key, emptyInnings(ball.innings, batting, bowling));
    }
    inningsMap.set(key, applyDelivery(inningsMap.get(key), ball));
  }
  return [...inningsMap.values()];
}

export function currentScoreboard(inningsList, match) {
  const current = inningsList[inningsList.length - 1] || emptyInnings(1, match.teamA, match.teamB);
  const first = inningsList.find((inn) => inn.number % 2 === 1 && Math.ceil(inn.number / 2) === match.cycle);
  const target = current.number % 2 === 0 && first ? first.runs + 1 : null;
  const remainingBalls = Math.max(0, 120 - current.legalBalls);
  const needed = target != null ? Math.max(0, target - current.runs) : null;
  return {
    innings: current.number,
    batting: current.batting,
    bowling: current.bowling,
    runs: current.runs,
    wickets: current.wickets,
    overs: current.overs,
    legalBalls: current.legalBalls,
    runRate: current.runRate,
    extras: current.extras,
    target,
    needed,
    remainingBalls,
    requiredRate: needed != null && remainingBalls > 0 ? Number(((needed / remainingBalls) * 6).toFixed(2)) : null,
  };
}

export function topScorer(innings) {
  const batters = Object.values(innings?.battingCard || {});
  if (!batters.length) return null;
  return batters.slice().sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
}

export function topBowler(innings) {
  const bowlers = Object.values(innings?.bowlingCard || {});
  if (!bowlers.length) return null;
  return bowlers.slice().sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
}

export function overRuns(balls, innings, over) {
  return balls
    .filter((ball) => ball.innings === innings && ball.over === over)
    .reduce((sum, ball) => sum + (Number(ball.runs) || 0), 0);
}

export function isOverComplete(balls, innings, over) {
  const legal = balls.filter((ball) => ball.innings === innings && ball.over === over && ball.legal).length;
  return legal >= 6;
}

export function inningsEnded(innings) {
  return innings.wickets >= 10 || innings.legalBalls >= 120;
}
