// What the agents of the other programs run on, which their creatures are chosen by.
import assert from "node:assert/strict";
import test from "node:test";
import { priceStep } from "../../../config/herdr-app/mods/session-panel/core/readers/api-prices.js";
import { AGAIN_MS, LOOK_MS } from "../../../config/herdr-app/mods/session-panel/flows/agent-models.js";
import { createPanelService } from "../../../config/herdr-app/mods/session-panel/flows/service.js";
import { HostError } from "../../../config/herdr-app/mods/session-panel/shared/errors.js";
import { createFakeHost, HOME } from "./support/fake-host.js";

const NOW = Date.UTC(2026, 11, 23, 12);
const FOLDER = `${HOME}/.copilot/session-state/11111111-2222-3333-4444-555555555555`;
const EVENTS = `${FOLDER}/events.jsonl`;

/** @param {string} model @param {string} id */
const call = (model, id) =>
  `${JSON.stringify({ type: "session.usage_record", id, timestamp: new Date(NOW).toISOString(), data: { usage: { model, reasoningEffort: "medium", inputTokens: 9 } } })}\n`;

/** @param {string} events */
const machine = (events) =>
  createFakeHost({
    now: NOW,
    files: { [EVENTS]: events, [`${FOLDER}/inuse.50.lock`]: "50", [`${FOLDER}/workspace.yaml`]: "cwd: /work\n" },
    parents: new Map([[50, 7]]),
  });
const AGENT = { address: "t1", program: "copilot", pid: 7, folder: "/work", title: "", seq: 1 };

for (const { model, step } of [
  { model: "gpt-6-luna", step: "small" },
  { model: "gpt-6.2-sol", step: "medium" },
  { model: "gemini-helium", step: "medium" },
  { model: "gemini-4-carbon", step: "high" },
  { model: "gpt-5.5", step: "high" },
  { model: "gpt-6.3-astra", step: "toughest" },
  { model: "mai-code-2-flash", step: "small" },
  { model: "gpt-9-mini", step: "small" },
  { model: "gemini-9-pro", step: null },
  { model: "gpt-9-nova", step: null },
]) {
  test(`${model} is ${step ?? "of no known price"}`, () => assert.equal(priceStep(model), step));
}

test("an agent's model is looked up again when it did something, and otherwise seldom", async () => {
  const fake = machine(call("gpt-6-luna", "a"));
  const service = createPanelService(fake.host);
  const luna = { t1: { model: "gpt-6-luna", effort: "medium", step: "small" } };
  assert.deepEqual(await service.models([AGENT]), luna);

  fake.files.set(EVENTS, call("gpt-6-luna", "a") + call("gpt-6.3-astra", "b"));
  fake.clock.now += AGAIN_MS;
  const before = fake.reads.length;
  assert.deepEqual(await service.models([AGENT]), luna);
  assert.equal(fake.reads.length, before, "nothing is read for an agent that did nothing");
  assert.equal((await service.models([{ ...AGENT, seq: 2 }])).t1?.step, "toughest");

  fake.files.set(EVENTS, call("gpt-6-luna", "c"));
  fake.clock.now += LOOK_MS;
  assert.equal((await service.models([{ ...AGENT, seq: 2 }])).t1?.step, "small");
  assert.deepEqual(await service.models([]), {});
});

test("one that has not called a model yet is left out, and looked at again soon", async () => {
  const fake = machine("\n");
  const service = createPanelService(fake.host);
  assert.deepEqual(await service.models([AGENT]), {});
  fake.files.set(EVENTS, call("gpt-6-luna", "a"));
  assert.deepEqual(await service.models([AGENT]), {});
  fake.clock.now += AGAIN_MS;
  assert.equal((await service.models([AGENT])).t1?.model, "gpt-6-luna");
});

test("a look that fails keeps what was known, and another program in the terminal does not", async () => {
  const fake = machine(call("gpt-6-luna", "a"));
  const service = createPanelService(fake.host);
  await service.models([AGENT]);
  fake.host.processTable = async () => {
    throw new HostError("ps: not found");
  };
  fake.clock.now += LOOK_MS;
  assert.equal((await service.models([AGENT])).t1?.model, "gpt-6-luna");
  assert.deepEqual(await service.models([{ ...AGENT, program: "antigravity" }]), {});
});
