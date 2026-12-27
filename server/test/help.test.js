import test from "node:test";
import assert from "node:assert/strict";
import { answerHelp } from "../src/help.js";
import { verifyGrounded } from "../src/ai.js";

test("help redirects match-stat questions", () => {
  const result = answerHelp("Who is the top scorer?");
  assert.equal(result.source, "redirect");
  assert.match(result.answer, /Ask the match/);
});

test("help explains prediction locks", () => {
  const result = answerHelp("How do predictions lock?");
  assert.match(result.answer, /lock/i);
});

test("numeric verifier rejects invented stats", () => {
  const facts = { runs: 42, wickets: 3 };
  assert.equal(verifyGrounded("They are 42/3", facts), true);
  assert.equal(verifyGrounded("They are 99/3", facts), false);
});
