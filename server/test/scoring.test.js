import test from "node:test";
import assert from "node:assert/strict";
import {
  applyDelivery,
  bucketForRuns,
  emptyInnings,
  oversNotation,
  predictionPoints,
  runRate,
} from "../src/scoring.js";

test("overs count legal balls only", () => {
  assert.equal(oversNotation(0), "0.0");
  assert.equal(oversNotation(5), "0.5");
  assert.equal(oversNotation(6), "1.0");
  assert.equal(oversNotation(19), "3.1");
});

test("run rate uses legal balls", () => {
  assert.equal(runRate(12, 6), 12);
  assert.equal(runRate(0, 0), 0);
});

test("wide is not a legal ball and adds extras", () => {
  let innings = emptyInnings(1, "India", "Australia");
  innings = applyDelivery(innings, {
    batter: "Rohit Sharma",
    bowler: "Pat Cummins",
    runs: 1,
    batRuns: 0,
    extras: 1,
    extraType: "wide",
    legal: false,
    wicket: false,
  });
  assert.equal(innings.runs, 1);
  assert.equal(innings.legalBalls, 0);
  assert.equal(innings.overs, "0.0");
  assert.equal(innings.battingCard["Rohit Sharma"].balls, 0);
});

test("prediction buckets and adjacent points", () => {
  assert.equal(bucketForRuns(5), "0-5");
  assert.equal(bucketForRuns(6), "6-10");
  assert.equal(bucketForRuns(11), "11+");
  assert.equal(predictionPoints("0-5", "0-5"), 10);
  assert.equal(predictionPoints("0-5", "6-10"), 3);
  assert.equal(predictionPoints("0-5", "11+"), 0);
});
