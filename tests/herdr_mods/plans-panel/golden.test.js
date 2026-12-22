// The goldens: what the session panel's Python helper answered for the plans, frozen when the JavaScript
// replaced it (2026-12-21) and moved here with that code. One test per file; a failing case is named in
// the message. The pure ones run on QuickJS too, the engine Herdr runs a mod in, skipped, saying so, when
// the engine packages are not installed (`inv javascript.install`).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { plansFlow } from "../../../config/herdr-app/mods/plans-panel/flows/plans.js";
import { describeFailures, runGolden } from "../golden-runner.js";
import { engineAvailable, runGoldenUnderQuickJs } from "../quickjs-runner.js";
import { coreFunctions } from "./core-functions.js";
import { answer, createFakeHost, HOME, PLANS_PY } from "./support/fake-host.js";

/** @import { FunctionTable, GoldenCase } from "../golden-runner.js" */

const REPO = new URL("../../../", import.meta.url);
const ROOT = REPO.pathname.replace(/^\/([A-Za-z]:)/u, "$1").replace(/\/$/u, "");

/**
 * @param {string} file
 * @returns {GoldenCase[]}
 */
const casesOf = (file) => JSON.parse(readFileSync(new URL(`./golden/${file}`, import.meta.url), "utf8")).cases;

/** @type {FunctionTable} */
const flowFunctions = {
  // The programs the Python ran (git, plans.py) are scripted by what the golden file says they printed.
  plansFlow: (
    /** @type {Record<string, string>} */ files,
    /** @type {{ plans?: Record<string, string>, git?: Record<string, string> }} */ script,
    /** @type {{ cwd: string, limit?: number, texts?: Record<string, string>, zone?: number, now?: number }} */ request,
  ) => {
    const underHome = Object.fromEntries(Object.entries(files).map(([name, text]) => [`${HOME}/${name}`, text]));
    const { host } = createFakeHost({
      files: { ...underHome, ...request.texts },
      offsetMinutes: request.zone ?? 0,
      now: (request.now ?? 1_766_138_400) * 1000,
      run: (command, args) => {
        if (command === "python3" && args[0] === PLANS_PY) return answer(script.plans?.[args.slice(1).join(" ")] ?? "");
        if (command !== "git") return undefined;
        const at = args.indexOf("-C");
        return answer(script.git?.[`${args[at + 1]}|${args.slice(at + 2).join(" ")}`] ?? "");
      },
    });
    return plansFlow(host, new Map(), { cwd: request.cwd, limit: request.limit ?? 8 });
  },
};

for (const [file, functions] of Object.entries({ "plans.json": coreFunctions, "plans-flow.json": flowFunctions })) {
  const cases = casesOf(file);
  test(`${file}: ${cases.length} cases as the Python answered them`, async () => {
    assert.ok(cases.length > 0);
    const outcomes = await runGolden({ cases, functions });
    assert.ok(
      outcomes.every((outcome) => outcome.ok),
      describeFailures(outcomes.filter((outcome) => !outcome.ok).slice(0, 5)),
    );
  });
}

for (const engine of /** @type {const} */ (["quickjs", "quickjs-ng"])) {
  const skip = engineAvailable(engine) ? false : `${engine} is not installed: run inv javascript.install`;
  test(`${engine}: plans.json`, { skip }, async () => {
    const cases = casesOf("plans.json");
    const table = "tests/herdr_mods/plans-panel/core-functions.js";
    const outcomes = await runGoldenUnderQuickJs({ engine, root: ROOT, cases, table });
    assert.equal(outcomes.length, cases.length);
    assert.ok(
      outcomes.every((outcome) => outcome.ok),
      describeFailures(outcomes),
    );
  });
}
