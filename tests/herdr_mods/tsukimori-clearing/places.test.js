// Which project lives where in the clearing, who sits where in it, and how its names are broken.
import assert from "node:assert/strict";
import test from "node:test";
import { groves } from "../../../config/herdr-app/mods/tsukimori-clearing/core/meadow.js";
import { hasRoom, heapOf, lines, swarm, troop, readTenants, seat, settle } from "../../../config/herdr-app/mods/tsukimori-clearing/core/places.js";
import { PLACES } from "../../../config/herdr-app/mods/tsukimori-clearing/core/spots.js";
import { agent, space } from "./support/fake-host.js";

/** @typedef {import("../../../config/herdr-app/mods/tsukimori-clearing/core/places.js").Tenants} Tenants */

const HOUR = 3_600_000;

/** @param {Record<string, number>} sizes how many sessions each project has */
const projects = (sizes) =>
  groves({
    terminals: [],
    published: undefined,
    models: undefined,
    agents: Object.entries(sizes).flatMap(([name, n]) => Array.from({ length: n }, (_, i) => agent(`${name}${i}`, name))),
    spaces: Object.keys(sizes).map((name) => ({ ...space(name, name), folder: `/work/${name}` })),
  });

/** @param {ReturnType<typeof settle>} settled */
const lives = ({ homes }) => Object.fromEntries([...homes].map(([place, grove]) => [grove.name, place]));

test("a new project takes the smallest free place that is large enough", () => {
  assert.deepEqual(lives(settle(projects({ river: 3, atlas: 8, moss: 4, kite: 5 }), {}, 0)), {
    river: "stones",
    atlas: "fire",
    moss: "fireflies",
    kite: "pond",
  });
});

test("a project keeps its place when it grows, when others come, and when its space is made anew", () => {
  const { tenants } = settle(projects({ river: 3 }), {}, 0);
  const later = projects({ atlas: 1, river: 7 }).map((grove) => ({ ...grove, id: `new-${grove.id}` }));
  assert.equal(lives(settle(later, readTenants(JSON.parse(JSON.stringify(tenants))), HOUR)).river, "stones");
});

test("a place is kept for who is away until no other is free, and then the longest away gives way", () => {
  let { tenants } = settle(projects({ a: 3 }), {}, 0);
  ({ tenants } = settle(projects({ b: 1 }), tenants, HOUR));
  assert.equal(tenants.stones?.project, "/work/a");
  const others = Object.fromEntries("cdefghij".split("").map((name) => [name, 1]));
  ({ tenants } = settle(projects({ b: 1, ...others }), tenants, 2 * HOUR));
  const homes = lives(settle(projects({ b: 1, late: 1 }), tenants, 3 * HOUR));
  assert.equal(homes.late, "stones");
  assert.notEqual(homes.b, "stones");
});

test("an eleventh project has no place, and the ten keep theirs", () => {
  const ten = projects(Object.fromEntries("abcdefghij".split("").map((name) => [name, 1])));
  const { tenants } = settle(ten, {}, 0);
  const settled = settle([...projects({ late: 2 }), ...ten], tenants, 1);
  assert.deepEqual(settled.without.map((grove) => grove.name), ["late"]);
  assert.equal(settled.homes.size, 10);
});

test("nothing is written again while nothing is new, but once an hour", () => {
  const all = projects({ a: 1 });
  const { tenants } = settle(all, {}, 0);
  assert.equal(settle(all, tenants, HOUR - 1).tenants, tenants);
  assert.notEqual(settle(all, tenants, HOUR).tenants, tenants);
});

test("two spaces of one folder have a place each, and what is not understood is not remembered", () => {
  const twins = projects({ a: 1, b: 1 }).map((grove) => ({ ...grove, folder: "/work/same" }));
  assert.equal(settle(twins, {}, 0).homes.size, 2);
  assert.deepEqual(readTenants({ fire: { project: 3 }, moon: { project: "x", seen: 1 }, pond: null }), {});
  assert.deepEqual(readTenants("nonsense"), {});
});

test("a full place counts who has no seat: who sleeps first, and nobody who needs you", () => {
  const [grove] = projects({ river: 9 });
  assert.ok(grove);
  for (const [i, one] of grove.sessions.entries()) one.status = i < 2 ? "idle" : i > 6 ? "blocked" : "working";
  const { boards, seats } = seat(new Map([["stones", grove]]));
  const room = PLACES.stones.seats.length + PLACES.stones.beside.length;
  assert.equal(seats.length, room);
  assert.equal(boards[0]?.more.length, 9 - room);
  assert.ok(boards[0]?.more.some((one) => one.status === "idle"));
  assert.ok(!boards[0]?.more.some((one) => one.status === "blocked"));
});

test("whoever has a seat keeps it when another goes, and who comes takes the first free one", () => {
  const [grove] = projects({ river: 3 });
  assert.ok(grove);
  const [first, second, third] = grove.sessions;
  assert.ok(first && second && third);
  const before = seat(new Map([["fire", grove]]));
  const after = seat(new Map([["fire", { ...grove, sessions: [third, { ...first, address: "new" }] }]]), before.taken);
  assert.deepEqual([...after.taken], [["river2", 2], ["new", 0]]);
});

for (const [hours, heap] of [
  [0, 0],
  [1, 1],
  [23, 2],
  [24, 3],
])
  test(`after ${hours} hours the leaves are heap ${heap}`, () => assert.equal(heapOf((hours ?? 0) * HOUR), heap));

for (const [all, drawn, rest] of [
  [0, 0, 0],
  [6, 6, 0],
  [7, 5, 2],
  [12, 5, 7],
])
  test(`of ${all} subagents ${drawn} are drawn`, () => {
    const helpers = Array.from({ length: Math.min(all ?? 0, 7) }, (_, i) => ({ id: `${i}`, name: "Read", runs: { model: null, effort: null } }));
    const shown = troop({ helpers, more: Math.max(0, (all ?? 0) - 7) });
    assert.deepEqual([shown.drawn.length, shown.rest], [drawn, rest]);
  });

test("the fireflies' lights go round one way, all round the glade, and none is on a creature, a name or a sign", () => {
  const spots = swarm();
  const [mx, my] = PLACES.fireflies.middle;
  assert.ok(spots.length >= 16, `${spots.length}`);
  for (const [right, low] of [[true, true], [true, false], [false, true], [false, false]])
    assert.ok(spots.some(({ x, y }) => x > mx + 8 === right && y > my === low), `none ${right ? "right" : "left"} ${low ? "below" : "above"}`);
  for (const [i, { x, y, turn }] of spots.entries()) {
    const next = spots[i + 1];
    if (next !== undefined && Math.hypot(next.x - x, next.y - y) < 17) assert.equal(next.turn, (turn + 3) % 4);
    for (const { seats, beside, sign } of Object.values(PLACES)) {
      for (const [a, b] of [...seats, ...beside]) assert.ok(x < a - 8 || x > a + 36 || y < b - 14 || y > b + 1, `on the one at ${a}, ${b}`);
      assert.ok(Math.abs(x - sign[0]) > 14 || y < sign[1] - 15 || y > sign[1], `on the sign at ${sign}`);
    }
  }
});

test("no creature or name lies on another, or under a sign, with every place full", () => {
  /** @type {{ what: string, left: number, right: number, top: number, bottom: number }[]} */
  const boxes = Object.entries(PLACES).flatMap(([name, place]) => [
    ...[...place.seats, ...place.beside].map(([x, y], i) => ({ what: `${name} ${i}`, left: x - 7, right: x + 36, top: y - 13, bottom: y + 1 })),
    { what: `${name}'s sign`, left: place.sign[0] - 14, right: place.sign[0] + 14, top: place.sign[1] - 15, bottom: place.sign[1] - 6 },
  ]);
  const clashes = boxes.flatMap((a, i) =>
    boxes
      .slice(i + 1)
      .filter((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
      .map((b) => `${a.what} and ${b.what}`),
  );
  assert.deepEqual(clashes, []);
});

for (const [what, view, room] of /** @type {const} */ ([
  ["a large window", { left: 82, right: 718, top: 154, pixel: 4, zoom: 1.2 }, true],
  ["half a window", { left: 190, right: 610, top: 100, pixel: 2, zoom: 1 }, false],
  ["a low one", { left: 82, right: 718, top: 270, pixel: 4, zoom: 1.2 }, false],
  ["one with large letters", { left: 0, right: 800, top: 0, pixel: 2, zoom: 1.2 }, false],
]))
  test(`the places show in ${what}: ${room}`, () => assert.equal(hasRoom(view), room));

for (const [name, broken] of /** @type {const} */ ([
  ["Postcards", ["Postcards"]],
  ["Harbour import timetable", ["Harbour import", "timetable"]],
  ["Lighthouse keeper roster", ["Lighthouse", "keeper roster"]],
  ["Moves the letters of old stations to the new store", ["Moves the", "letters of old…"]],
  ["Donaudampfschifffahrtsgesellschaft", ["Donaudampfschif…"]],
]))
  test(`"${name}" is written as ${broken.length} line(s)`, () => assert.deepEqual(lines(name), broken));
