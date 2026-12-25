// Opening the decision page. No test here goes near the page's own port or starts a program.
import assert from "node:assert/strict";
import test from "node:test";
import { addressOf, looking, PAGE, showing, windowsScript } from "../../../config/herdr-app/mods/tsukimori-clearing/core/decide.js";
import { createDecide, OPENING_MS } from "../../../config/herdr-app/mods/tsukimori-clearing/flows/decide.js";
import { createFakeHost } from "./support/fake-host.js";
import { byId, createClearingCx, loadMod } from "./support/view-world.js";

const STAND_IN = { port: 1, path: "/desk/index.html", title: "Stand-in (test)" };

/** @param {Partial<ReturnType<typeof createFakeHost>["world"]>} [facts] @param {string} [platform] */
function desk(facts = {}, platform = "windows") {
  const fake = createFakeHost();
  Object.assign(fake.world, facts);
  return { ...fake, decide: createDecide({ ...fake.host, platform }, STAND_IN) };
}

test("the page is shown with one program, and nothing is said", async () => {
  const { decide, world } = desk({ out: "forward" });
  await decide.open();
  assert.deepEqual(world.started.map(([command]) => command), ["powershell.exe"]);
  assert.deepEqual(world.notes, []);
  assert.equal(decide.isThere(), true);
});

test("where nothing listens, that is said in plain words, and the next press tries at once", async () => {
  const { decide, world } = desk({ out: "none" });
  await decide.open();
  assert.equal(world.notes[0]?.title, "The decision page is not open");
  assert.match(world.notes[0]?.body ?? "", /Nothing listens at 127\.0\.0\.1:1\./u);
  assert.equal(decide.isThere(), false);
  world.out = "opened";
  await decide.open();
  assert.equal(world.started.length, 2);
});

test("on Linux the system's list is asked first, and the browser is not started for nothing", async () => {
  const { decide, world } = desk({ out: "" }, "linux");
  await decide.open();
  assert.deepEqual(world.started, [["ss", ["-Hltn", "sport = :1"]]]);
  assert.equal(world.notes.length, 1);
  world.out = "LISTEN 0 5 127.0.0.1:1 0.0.0.0:*";
  await decide.open();
  assert.deepEqual(world.started.at(-1), ["xdg-open", [addressOf(STAND_IN)]]);
});

test("a second press while it opens starts nothing, and a later one does", async () => {
  const { decide, world } = desk({ out: "opened" });
  await Promise.all([decide.open(), decide.open()]);
  assert.equal(world.started.length, 1);
  world.now += OPENING_MS;
  await decide.open();
  assert.equal(world.started.length, 2);
});

test("a browser that does not start is said with the address, and the reason goes to the log", async () => {
  const { decide, warnings, world } = desk({ failure: "no such program" });
  await decide.open();
  assert.match(world.notes[0]?.body ?? "", /http:\/\/127\.0\.0\.1:1\/desk\/index\.html$/u);
  assert.match(warnings[0] ?? "", /no such program/u);
});

test("on Windows the script looks for a listener, then for the window by its literal title, and opens one last", () => {
  const script = showing("win32", STAND_IN).args.at(-1) ?? "";
  const at = ["-contains 1)", String.raw`-match '^(\(\d+\) )?Stand-in \(test\)($| - )'`, "AppActivate", "--app=http://127.0.0.1:1/desk/index.html"].map(
    (part) => script.indexOf(part),
  );
  assert.ok(!at.includes(-1), `${at}: ${script}`);
  assert.deepEqual(at, at.toSorted((a, b) => a - b));
  assert.ok(windowsScript({ ...STAND_IN, title: "It's" }).includes("It''s"));
  assert.ok(!script.includes('"'), "one argument, without a double quote in it");
});

test("macOS has no list that is known here, so its opener is tried", async () => {
  assert.equal(looking("darwin", STAND_IN), null);
  const { decide, world } = desk({}, "darwin");
  await decide.open();
  assert.deepEqual(world.started, [["open", [addressOf(STAND_IN)]]]);
});

test("the command and the key D open the page, and the click shows only where there is one", async (t) => {
  const fake = createFakeHost();
  const Mod = await loadMod(t, fake);
  const world = createClearingCx();
  const view = new Mod();
  view.init(undefined, world.cx);
  const draw = () => view.render(world.cx).node;
  fake.command("clearing");
  await world.settle();
  world.second();
  await world.settle();
  assert.equal(fake.world.started.length, 1, "one look when the scene opens");
  assert.equal(byId(draw(), "decide"), undefined);
  world.second();
  await world.settle();
  assert.equal(fake.world.started.length, 1, "and none after it");
  fake.world.out = "opened";
  fake.world.now += OPENING_MS;
  fake.command("decide");
  await world.settle();
  assert.ok(byId(draw(), "decide"));
  const script = fake.world.started.at(-1)?.[1].at(-1) ?? "";
  assert.ok(script.includes(addressOf(PAGE)));
});
