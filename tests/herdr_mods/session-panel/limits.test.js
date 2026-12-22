// The limits of each program: what its own words come to, and where and how often they are read. The formats are
// the programs' own, seen on 2026-12-23, with invented values.
import assert from "node:assert/strict";
import test from "node:test";
import {
  antigravityLimits,
  claudeLimits,
  codexLimits,
  copilotLimits,
  programLimits,
  windowWord,
} from "../../../config/herdr-app/mods/session-panel/core/limits.js";
import { ANTIGRAVITY_KEPT, ANTIGRAVITY_MS } from "../../../config/herdr-app/mods/session-panel/flows/limits.js";
import { createPanelService } from "../../../config/herdr-app/mods/session-panel/flows/service.js";
import { answer, CACHE, createFakeHost, HOME } from "./support/fake-host.js";

const NOW = Date.UTC(2026, 11, 23, 12);
const SECONDS = NOW / 1000;
const LATER = SECONDS + 86_400;

/** @param {string} timestamp @param {unknown} limits @returns {string} the row Codex writes after a reply */
const codexRow = (timestamp, limits) =>
  JSON.stringify({ timestamp, type: "event_msg", payload: { type: "token_count", info: null, rate_limits: limits } });

/** @param {number} used @param {number} [minutes] */
const codexWindow = (used, minutes = 43_200) => ({ used_percent: used, window_minutes: minutes, resets_at: LATER });

/** @param {string} retrievedAt @param {Record<string, unknown>} snapshots */
const copilotAccount = (retrievedAt, snapshots) => ({
  retrievedAt,
  response: { login: "someone", quota_reset_date_utc: "2027-01-01T00:00:00.000Z", quota_snapshots: snapshots },
});
/** @param {Record<string, unknown>} accounts */
const copilotFile = (accounts) =>
  `// written by the program\n  // do not edit\n${JSON.stringify({ copilotUserCache: accounts }, null, 2)}`;

const AGY = JSON.stringify({
  command: {
    data: {
      groups: [
        {
          name: "Gemini Models",
          buckets: [{ window: "weekly", remaining_fraction: 0.0068, reset_time: "2026-12-28T13:29:18Z" }],
        },
      ],
    },
  },
});

for (const [minutes, word] of /** @type {const} */ ([
  [300, "5 hour"],
  [1440, "daily"],
  [4320, "3 day"],
  [10_080, "weekly"],
  [43_200, "monthly"],
])) {
  test(`a window of ${minutes} minutes is called ${word}`, () => assert.equal(windowWord(minutes), word));
}

test("a window that has reset since is not shown, nor a program without one", () => {
  const saved = {
    rate_limits: {
      five_hour: { used_percentage: 40, resets_at: 100 },
      seven_day: { used_percentage: 90.4, resets_at: 9000 },
    },
  };

  const shown = programLimits({ claude: claudeLimits(saved, 50), copilot: { windows: [], said: 1 } }, 200);

  assert.deepEqual(
    shown.map((program) => [program.key, program.windows]),
    [["claude", [{ name: "seven_day", minutes: 10_080, used: 90, resets: 9000 }]]],
  );
  assert.deepEqual(programLimits({}, 200), []);
});

test("Codex: the newest row of any file counts, and one without limits does not", () => {
  const found = codexLimits([
    codexRow("2026-12-22T10:00:00.000Z", { primary: codexWindow(55.4, 300), secondary: codexWindow(20, 10_080) }),
    codexRow("2026-12-21T10:00:00.000Z", { primary: codexWindow(10) }),
    codexRow("2026-12-23T10:00:00.000Z", null),
    'half a line with "rate_limits"',
  ]);

  assert.deepEqual(
    found.windows.map(({ minutes, used }) => [minutes, used]),
    [
      [300, 55],
      [10_080, 20],
    ],
  );
  assert.equal(found.said, Date.UTC(2026, 11, 22, 10) / 1000);
});

for (const { name, snapshots, used } of [
  {
    name: "a free plan counts chats",
    snapshots: {
      chat: { percent_remaining: 98.6, unlimited: false, has_quota: true },
      completions: { percent_remaining: 3, unlimited: false, has_quota: true },
      premium_interactions: { percent_remaining: 0, unlimited: false, has_quota: false },
    },
    used: [1],
  },
  {
    name: "a paid plan counts premium requests",
    snapshots: {
      chat: { percent_remaining: 100, unlimited: true, has_quota: true },
      premium_interactions: { percent_remaining: 40, unlimited: false, has_quota: true },
    },
    used: [60],
  },
  { name: "nothing runs out", snapshots: { chat: { percent_remaining: 100, unlimited: true } }, used: [] },
]) {
  test(`Copilot: ${name}`, () => {
    const file = copilotFile({
      old: copilotAccount("2026-12-20T00:00:00.000Z", { chat: { percent_remaining: 7, has_quota: true } }),
      new: copilotAccount("2026-12-22T00:00:00.000Z", snapshots),
    });

    assert.deepEqual(
      copilotLimits(file).windows.map((window) => window.used),
      used,
    );
  });
}

for (const text of [null, "", "not JSON", "[]", '{"copilotUserCache":[1]}', '{"command":{"data":null}}']) {
  test(`text that is not what is expected has no limits: ${text}`, () => {
    assert.deepEqual(copilotLimits(text).windows, []);
    assert.deepEqual(antigravityLimits(text ?? "", 1).windows, []);
    assert.deepEqual(codexLimits([text ?? ""]).windows, []);
  });
}

test("Antigravity: a window for each group of models", () => {
  const [window] = antigravityLimits(AGY, SECONDS).windows;

  assert.deepEqual([window?.of, window?.minutes, window?.used], ["Gemini Models", 10_080, 99]);
});

// ---- what is read, and how often

const CODEX_DAY = `${HOME}/.codex/sessions/2026/12/22`;

/** @param {Record<string, string>} [files] @param {string} [platform] @param {number} [bigAt] */
function machine(files = {}, platform = "linux", bigAt = undefined) {
  return createFakeHost({
    now: NOW,
    platform,
    bigAt,
    files,
    run: (command) => (command === "agy" ? answer(AGY) : command === "git" ? answer("") : undefined),
  });
}

/** Lets a read that nobody waits for come to its end. */
const settled = () => new Promise((resolve) => setImmediate(resolve));

/**
 * @param {ReturnType<typeof createPanelService>} service
 * @param {{ running?: string[], askAntigravity?: boolean }} [request]
 */
async function shown(service, request = {}) {
  const status = await service.status({ claude: false, folder: null, ...request });
  assert.ok("limits" in status, JSON.stringify(status));
  return status.limits.map((program) => [program.key, ...program.windows.map((window) => window.used)]);
}

for (const bigAt of [undefined, 1000]) {
  test(`Codex's limits come from the end of its newest files${bigAt ? ", too large to read by lines too" : ""}`, async () => {
    const filler = `${JSON.stringify({ type: "response_item", payload: "x".repeat(200) })}\n`.repeat(100);
    const fake = machine(
      {
        [`${CODEX_DAY}/rollout-2026-12-22T09-00-00-a.jsonl`]: `${filler}${codexRow("2026-12-22T11:00:00.000Z", { primary: codexWindow(30) })}\n`,
        [`${CODEX_DAY}/rollout-2026-12-22T10-00-00-b.jsonl`]: `${codexRow("2026-12-22T10:30:00.000Z", { primary: codexWindow(20) })}\n`,
      },
      "linux",
      bigAt,
    );

    assert.deepEqual(await shown(createPanelService(fake.host), { askAntigravity: false }), [["codex", 30]]);
  });
}

for (const [platform, folder] of [
  ["windows", "AppData/Local/copilot"],
  ["darwin", "Library/Caches/copilot"],
  ["linux", ".cache/copilot"],
]) {
  test(`Copilot's file is where it keeps it on ${platform}`, async () => {
    const file = copilotFile({
      a: copilotAccount("2026-12-22T00:00:00.000Z", { chat: { percent_remaining: 75, has_quota: true } }),
    });
    const fake = machine({ [`${HOME}/${folder}/copilot-user-cache.json`]: file }, platform);

    assert.deepEqual(await shown(createPanelService(fake.host), { askAntigravity: false }), [["copilot", 25]]);
  });
}

test("Antigravity is asked behind the answer, and what it said is kept for the next run", async () => {
  const fake = machine();
  const service = createPanelService(fake.host);

  assert.deepEqual(await shown(service), []); // nothing is waited for
  await settled();
  assert.deepEqual(await shown(service), [["antigravity", 99]]);

  const next = machine({ [`${CACHE}/${ANTIGRAVITY_KEPT}`]: fake.files.get(`${CACHE}/${ANTIGRAVITY_KEPT}`) ?? "" });
  assert.deepEqual(await shown(createPanelService(next.host)), [["antigravity", 99]]);
  assert.deepEqual(next.runs, []);
});

test("Antigravity is asked once a day, and every quarter of an hour while it runs", async () => {
  const fake = machine();
  const service = createPanelService(fake.host);
  const asked = () => fake.runs.filter(([command]) => command === "agy").length;
  /** @param {number} ms @param {string[]} running */
  const after = async (ms, running) => {
    fake.clock.now += ms;
    await shown(service, { running });
    await settled();
    return asked();
  };

  assert.equal(await after(0, []), 1);
  assert.equal(await after(ANTIGRAVITY_MS.running, []), 1);
  assert.equal(await after(0, ["antigravity"]), 2);
  assert.equal(await after(ANTIGRAVITY_MS.idle, []), 3);
});

test("without Antigravity on the machine it is not tried again and again, and with the switch off never", async () => {
  const fake = createFakeHost({ now: NOW });
  const service = createPanelService(fake.host);

  await shown(service, { askAntigravity: false });
  assert.deepEqual(fake.runs, []);
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(await shown(service), []);
    await settled();
    fake.clock.now += 60_000;
  }
  assert.equal(fake.runs.length, 1);
});
