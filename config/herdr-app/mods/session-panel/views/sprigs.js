// Tiny original pixel creatures that mark where one turn ends and the next begins. What a turn
// cost picks which one, so a costly turn stands out by size and temper: a sprout, a mushroom, a
// butterfly, a moth, a squirrel, a hare, a fox, a badger, a boar, a lynx, a bear and, rarely, a stag
// spirit of our own. Their colours come from the sidebar forest and leave the theme's own alone. The
// steps are fixed dollar amounts: $0, 0.25, 0.75, 2, 5, 12 and 30 are each about half as common as
// the one below. Over 1,875 turns in 135 days (2026-12-20) they came up 41, 23, 17, 10, 5, 2.6 and
// 1.3 times in a hundred. The third to the sixth of these are split between two or three creatures.
import { div } from "gpui-kit";
import { settings } from "herdr";

const PIXEL = 2; // px for one pixel

// Small letters are a colour, the capital of one its light or its shade. Leaf (a, A) and moss (m); cream
// stem (s, t, T); cap (c, C, h); seed (z, Z, e); firefly gold (f); blush (v); the white of an eye's light
// (w) and its dark (k); the butterfly's lilac (d, D, F); the fox's orange (o, O, G); the boar's browns (b, B, u),
// ruff (r), snout (n) and tusks (q); the squirrel's russet (R, S, E); the hare's fawn (H, I, J); the
// badger's greys (K, L, M); the lynx's sand (N, P, Q); the bear's blue-greys (g, j, i); the stag's coat
// (x, X, y) and the light in its antlers (l, p).
/** @type {Record<"dark" | "light", Record<string, import("herdr").HexColour>>} */
const PALETTE = {
  dark: {
    a: "#7ba562",
    A: "#b3d688",
    m: "#3d5a3f",
    s: "#efe6cd",
    t: "#d9bd94",
    T: "#c4bca6",
    c: "#cf6f5f",
    C: "#8f463f",
    h: "#e59a83",
    z: "#d9c48f",
    Z: "#a8905f",
    e: "#f0e2b8",
    f: "#ffd977",
    v: "#f2a09c",
    w: "#fffaf0",
    k: "#1d1a1f",
    d: "#a796d6",
    D: "#75659f",
    F: "#d0c4f0",
    o: "#e08b48",
    O: "#a95f30",
    G: "#f3b173",
    b: "#a5764f",
    u: "#6d4a36",
    n: "#ea9f96",
    q: "#fffaf0",
    g: "#6f7690",
    j: "#98a0bd",
    i: "#474c63",
    x: "#f2efdc",
    X: "#fffdf2",
    y: "#bdb497",
    l: "#c9fff0",
    p: "#7fcfc0",
    r: "#e2cfa4",
    B: "#cfa271",
    R: "#cd6a40",
    S: "#8a4028",
    E: "#e99467",
    H: "#c2a888",
    I: "#8f7658",
    J: "#dec9a9",
    K: "#8b8d98",
    L: "#5c5e6a",
    M: "#b3b5bf",
    N: "#d8b47c",
    P: "#99734a",
    Q: "#efd6a6",
  },
  light: {
    a: "#6f9157",
    A: "#94b873",
    m: "#97b088",
    s: "#e6d6b0",
    t: "#cfae7f",
    T: "#c0a983",
    c: "#c4604f",
    C: "#93423a",
    h: "#d98871",
    z: "#c9ac6c",
    Z: "#98793f",
    e: "#dcc68c",
    f: "#d9a52c",
    v: "#e58a86",
    w: "#fffaf0",
    k: "#2b2320",
    d: "#8a78c0",
    D: "#62529a",
    F: "#ab9cd8",
    o: "#cf7430",
    O: "#9c5020",
    G: "#e39a58",
    b: "#95693f",
    u: "#64422c",
    n: "#db847c",
    q: "#fff3d0",
    g: "#5f6783",
    j: "#8089a8",
    i: "#3f455c",
    x: "#d9c9a2",
    X: "#e9dcbc",
    y: "#a18e69",
    l: "#2fae98",
    p: "#1f7d6f",
    r: "#7a6040",
    B: "#b48552",
    R: "#b9552f",
    S: "#7d3a24",
    E: "#d67c50",
    H: "#ab8c66",
    I: "#7e6446",
    J: "#c8ac85",
    K: "#787a86",
    L: "#4f515d",
    M: "#a0a2ad",
    N: "#c49a5c",
    P: "#855f38",
    Q: "#dcb980",
  },
};

/** @typedef {{ from: number, name: string, rows: string[] }} Creature */
/** @typedef {{ x: number, y: number, width: number, height: number, key: string }} Piece */

// Least cost first. `from` is a turn's cost in USD at list prices.
/** @type {Creature[]} */
export const CREATURES = [
  {
    from: 0,
    name: "a sprout",
    rows: [
      ".AAa...AAa.",
      "Aaaaa.aaaaa",
      ".aaa.a.aaa.",
      ".....a.....",
      "...ezzzz...",
      "..ezzzzzz..",
      ".ezwkzwkzz.",
      ".zzkkzkkzz.",
      ".zvzzkzzvz.",
      ".ZzzzzzzzZ.",
      "mmZZZZZZZmm",
    ],
  },
  {
    from: 0.25,
    name: "a mushroom",
    rows: [
      "....hhccc....",
      "..hhcwwcccc..",
      ".hwwcwwccwwc.",
      "hcwwcccccwwcc",
      "cccccwwcccccc",
      "CCCCCCCCCCCCC",
      "..tsssssssT..",
      "...swkswks...",
      "...skkskks...",
      "..asvsksvs.a.",
      ".Aasssssssaa.",
      "mmmmmmmmmmmmm",
    ],
  },
  {
    from: 0.75,
    name: "a butterfly",
    rows: [
      "...ss...ss...",
      ".....s.s.....",
      "Fdd..sss..ddd",
      "Fddddkskddddd",
      "FdssdsssdssdD",
      "ddfkdsssdkfdd",
      ".DdddsssdddD.",
      "..DddsssddD..",
      "...ddsssdd...",
      "..ddvdsdvdd..",
      "..DddDsDddD..",
      "...D..a..D...",
      "..mmmAammmm..",
    ],
  },
  {
    from: 1.25,
    name: "a moth",
    rows: [
      ".....f.....f.....",
      "......f...f......",
      "www....fdf....www",
      "wssss..ddd..ssssw",
      ".ssssssdDdssssss.",
      ".tsfffssdssfffst.",
      "..sfkfssDssfkfs..",
      "..ttfsssdsssftt..",
      "....tsssDssst....",
      "...ssstsdstsss...",
      "...sft..D..tfs...",
      "...ss.......ss...",
      "....t.......t....",
      "..mmmmmmammmmmm..",
    ],
  },
  {
    from: 2,
    name: "a squirrel",
    rows: [
      "..EERR...........",
      ".ERRRRR.RR.....RR",
      "ERRSSRR.RvRRRRRvR",
      "RRS..RR.ERRRRRRRR",
      "RR...RR.RwkRRRwkR",
      "....RRR.RkkRRRkkR",
      "..RRRRS.RsssksssR",
      ".ERRRS..vRsssssRv",
      "ERRRRS...RRRRRRR.",
      "RRRRRS..ERRuuuRR.",
      "RRRRRRRRRsRoooRs.",
      "SRRRRRRRRssoGosR.",
      ".SRRRRRRRsssssRR.",
      "..SSSRRRRRsssRRR.",
      "mmmmmmmSSmmmSSmmm",
    ],
  },
  {
    from: 2.75,
    name: "a hare",
    rows: [
      "...HH...HH...",
      "...Hv...vH...",
      "...Hv...vH...",
      "...HvH.HvH...",
      "...JHHHHHH...",
      "..JHHHHHHHH..",
      "..HwkHHHwkH..",
      "..HkkHHHkkH..",
      "..vHssnssHv..",
      "...HsssssH...",
      "..JHHsssHH...",
      ".JHHsssssHHww",
      ".HHHsssssHHww",
      ".IHssHHHssHI.",
      "mmammmmmmmafm",
    ],
  },
  {
    from: 3.75,
    name: "a fox",
    rows: [
      "....o.........o.",
      "....oo.......oo.",
      "....ovo.....ovo.",
      "....GGGoooooooo.",
      "....GoooooooooO.",
      "....oowkooowkoo.",
      "....ookkoookkoo.",
      ".ww.wwwwwkwwwww.",
      "wwww.vwwwwwwwv..",
      "wwoo...wwwww....",
      "wooo..Gooooo....",
      "oooo.Goowwwoo...",
      "Ooooooowwwwoo...",
      ".OOOooooooooo...",
      "mmmOOmOOmmOOmmmm",
    ],
  },
  {
    from: 5,
    name: "a badger",
    rows: [
      ".........ww.....ww..",
      ".....MMMKwkkwwwkkwK.",
      "...MMKKKwwkkwwwkkww.",
      "..MKKKKKwwkkwwwkkww.",
      ".MKKKKKKwwwkwwwwkww.",
      "MKKKKKKKwwkkwwwkkww.",
      "MKKKKKKKwwkkwwwkkww.",
      "KKKKKKKKKwwkwwwkwwK.",
      "KKKKKKKKKvwwwwwwwvK.",
      "KKKKKKKKKKwwkkkwwKK.",
      "LKKKKKKKKKKwwkwwKKK.",
      "LKKKKKKKKKKKwwwKKK..",
      "LLKKKKKKKKKKKKKKKL..",
      ".LLKKKLLKKKLLKKKLL..",
      "...LLL...LLL..LLL...",
      "mmmmmmmmmmmmmmmmmmmm",
    ],
  },
  {
    from: 8,
    name: "a boar",
    rows: [
      ".......r.r.r........",
      ".....rrrrrrrrr......",
      "...BBrrrrrrrrruu..uu",
      "..BBbbrrrrrrruvvbbvu",
      ".Bbbbbbrrrrrbbbbbbbb",
      ".bbbbbbbbrbbBBBbbbbb",
      "ubbbbbbbbbbbBbbbbbbb",
      "u.bbbbbbbbbbwkbbbwkb",
      "..bbbbbbbbbbkkbbbkkb",
      "..bbbbbbbbbvqnnnnnqv",
      "..ubbbbbbbbbqnknknqb",
      "..ubbbbbbbbubbnnnbbu",
      "..uubbbbbbuuubbbbbu.",
      "...bbuubbuubbuubbu..",
      "...uu..uu..uu..uu...",
      "mmmmmmmmmmmmmmmmmmmm",
    ],
  },
  {
    from: 12,
    name: "a lynx",
    rows: [
      ".P.............P.",
      ".PN...........NP.",
      ".NNN.........NNN.",
      ".NvNNNNNNNNNNNvN.",
      ".QNNNPNNPNNPNNNN.",
      "..NNNNPNPNPNNNN..",
      "..NNwkNNNNNwkNN..",
      "..NNkkNNNNNkkNN..",
      "wwNNNwwwkwwwNNNww",
      ".wwvNwwwwwwwNvww.",
      "..wwwNwwkwwNwww..",
      "...w.NNwwwNN.w...",
      "....QNNwwwNNN....",
      "....NPNwwwNPNN.NP",
      "....NNNNwNNNNNNN.",
      "....wwwNNNwww....",
      "mmmmmmmmmmmmmmmmm",
    ],
  },
  {
    from: 18,
    name: "a bear",
    rows: [
      "..ggg.......ggg..",
      ".ggvgg.....ggvgg.",
      ".gvvggjjjjjggvvg.",
      ".ggjjjjjjjjjjjgg.",
      "..gjjjjjjjjjjjg..",
      "..gjjwkjjjwkjjg..",
      "..gjjkktttkkjjg..",
      "..gvvttkkkttvvg..",
      "..igjtttktttjgi..",
      "...iggtttttggi...",
      "..gggjjjjjjjggg..",
      ".ggggjtttttjgggg.",
      ".ggjgtttttttgjgg.",
      ".iggjtttttttjggi.",
      "..iggtttttttggi..",
      "..iiggtttttggii..",
      ".tttggiiiiiggttt.",
      "mmmmmmmmmmmmmmmmm",
    ],
  },
  {
    from: 30,
    name: "the stag spirit",
    rows: [
      "......l...l.....l...l..",
      "....l.l..l.......l..l.l",
      "....l.l..l.l...l.l..l.l",
      ".....ll..p.p...p.p..ll.",
      ".......ppppp...ppppp...",
      "..........pp...pp......",
      ".....xxx.XXxxxxxxx.xxx.",
      "......vvxXxxxlxxxxxvv..",
      ".........xxxxlxxxx.....",
      ".........xwkxxxwkx.....",
      ".........xkkxxxkkx.....",
      ".........vxxsssxxv.....",
      "..........xsskssx......",
      "..xx.....xxxssssxx.....",
      "..sxxxxxxxxxwwwxxx.....",
      "...xxlxxxlxxxwxxxx.....",
      "...yxxxxxxxxxxxxxy.....",
      "...yx.yx.....xy.xy.....",
      "...yx.yx.....xy.xy.....",
      ".a.ZZ.ZZ.f.a.ZZ.ZZ..a..",
      "mamfmmmamfmmamfmmmmamfm",
    ],
  },
];

/** @param {number | null | undefined} usd */
export const creatureFor = (usd) => CREATURES.findLast((c) => (usd ?? 0) >= c.from) ?? CREATURES[0];

// The rectangles that paint a map: runs of one key, and equal runs in rows that follow each other as one.
/**
 * @param {string[]} rows
 * @returns {Piece[]}
 */
function piecesOf(rows) {
  /** @type {Piece[]} */
  const pieces = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      let end = x + 1;
      while (row[end] === row[x]) end += 1;
      const [key, width, from] = [row[x], end - x, x];
      x = end;
      if (key === ".") continue;
      const above = pieces.find((p) => p.key === key && p.x === from && p.width === width && p.y + p.height === y);
      if (above) above.height += 1;
      else pieces.push({ x: from, y, width, height: 1, key });
    }
  });
  return pieces;
}

// Worked out once: a render shows one for every turn, and has some 50 ms in all.
const PIECES = new Map(CREATURES.map((c) => [c, piecesOf(c.rows)]));

/** @param {number} usd */
export function sprig(usd) {
  const creature = creatureFor(usd);
  const colours = PALETTE[settings().dark ? "dark" : "light"];
  return div()
    .flex_none()
    .relative()
    .w(creature.rows[0].length * PIXEL)
    .h(creature.rows.length * PIXEL)
    .children(
      (PIECES.get(creature) ?? []).map(({ x, y, width, height, key }) =>
        // A third of a pixel of overlap hides seams at a fractional zoom.
        div()
          .absolute()
          .left(x * PIXEL)
          .top(y * PIXEL)
          .w(width * PIXEL + 0.3)
          .h(height * PIXEL + 0.3)
          .bg(colours[key]),
      ),
    );
}
