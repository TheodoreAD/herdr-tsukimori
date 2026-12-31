// Which records of a transcript hold what the person asked.
import assert from "node:assert/strict";
import test from "node:test";
import { typed } from "../../../config/herdr-app/mods/herdr-sessions/core/transcript.js";

/** @param {string} content */
const said = (content) => typed({ type: "user", message: { role: "user", content } });

test("a prompt that starts with a paste is the person's, without the paste's tags", () => {
  assert.equal(said('<pasted_content id="1">hinges: brass</pasted_content> Use these hinges.'), "hinges: brass Use these hinges.");
});

test("a note that is nobody's prompt still is none", () => {
  assert.equal(said("<hc>a terminal ended</hc>"), undefined);
});
