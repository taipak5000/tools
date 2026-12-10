// Pixel-art (ドット絵) cockatiel mascot — オカメインコ, the hub's mascot.
//
// Shape reference (user-supplied PIXTA pixel-art, 2026-12-10): three
// front-facing cockatiels on one perch — compact, symmetrical and very
// ROUND: an egg-like plump body with the head merged into one soft
// mass, wings as simple curved shapes hugging the sides, feet gripping
// the perch and only a short tail tip peeking below it. The crest is a
// TIDY, combed tuft: one smooth swept shape with at most a couple of
// subtle feather separations — never a wild spiky fan. The sprite is
// drawn pixel-by-pixel on a 44-wide grid in layers (tail / perch /
// toes / body / head / crest / eyes) so the parts can move
// independently: the tail sways, the crest wiggles gently, the eyes
// blink, and the whole body bobs on its perch. Crest poses — up
// (cheerful), mid (relaxed), flat (sleepy, swept back flat) — always
// stay neat and together.
//
// Three colour variants swap the palette of the same sprite:
//   normal     — grey body, yellow head/crest, orange cheeks
//   lutino     — cream-white body, yellow head/crest, orange cheeks
//   whiteface  — pale white head/crest, no orange cheeks, light grey body
//
// CockatielGroup renders the full bird in a 44 wide x 53 tall local box
// (perch branch at y=45-48, tail tip at y=52) for placing inside the
// banner SVG. CockatielAvatarSVG renders the head crop for round avatars.

import { useEffect, useState, type ReactNode } from "react";

export type BirdVariant = "normal" | "lutino" | "whiteface";

export const BIRD_VARIANTS: { id: BirdVariant; label: string }[] = [
  { id: "normal", label: "ノーマル" },
  { id: "lutino", label: "ルチノー" },
  { id: "whiteface", label: "ホワイトフェイス" },
];

type Palette = Record<string, string>;

const BASE_PALETTE: Palette = {
  Y: "#ffd94d", // head / crest yellow
  y: "#f0c02e", // yellow shade
  O: "#ff8c36", // orange cheek patch
  o: "#e87424", // cheek shade
  G: "#b9bec7", // body grey
  g: "#9aa1ad", // grey shade / wings
  W: "#f4f6f8", // white wing patch
  w: "#e9ecf0", // pale belly
  B: "#969ca3", // beak
  b: "#6c7279", // beak dark / nostrils
  E: "#26262c", // eye
  e: "#ffffff", // eye highlight
  F: "#c9a0a0", // feet
  f: "#b28686", // feet shade
  T: "#a9afba", // tail
  t: "#8c93a0", // tail barring / edges
  "1": "#b07f4a", // perch top
  "2": "#8a5a34", // perch
  "3": "#7c4f2c", // perch shade
  "4": "#5d3a22", // perch dark / knot
  L: "#69966b", // leaf
  l: "#557d55", // leaf shade
  R: "#c96f6f", // seed bowl rim
  r: "#ac5454", // seed bowl
  S: "#e6cf92", // seeds
  s: "#d9a94e", // seed dots
};

const PALETTES: Record<BirdVariant, Palette> = {
  normal: BASE_PALETTE,
  lutino: {
    ...BASE_PALETTE,
    G: "#f6efdd", // cream-white body
    g: "#eadfc2", // wing shade
    W: "#fffdf6", // wing patch
    w: "#fffaf0", // belly
    B: "#dfa05e", // warm beak
    b: "#bd7f3e",
    T: "#f1e7cb", // tail
    t: "#ddcda1",
  },
  whiteface: {
    ...BASE_PALETTE,
    Y: "#f5f7f9", // pale white head / crest (no yellow)
    y: "#dde2e8",
    O: "#eef1f4", // cheeks match the head — no orange
    o: "#d9dee5",
    G: "#ccd1d9", // light grey body
    g: "#aab1bc",
    W: "#ffffff",
    w: "#f3f5f7",
    B: "#a9afb8", // grey beak
    b: "#7e858f",
    T: "#c6ccd4",
    t: "#9fa7b2",
  },
};

const AVATAR_BG: Record<BirdVariant, { bg: string; disc: string }> = {
  normal: { bg: "#f3e3bd", disc: "#fbeecb" },
  lutino: { bg: "#f3e3bd", disc: "#fbeecb" },
  whiteface: { bg: "#dfe7ee", disc: "#eef3f8" },
};

const GRID_W = 44;

type Layer = { dy: number; rows: string[] };

// Short tail: mostly hidden behind the body and perch, only the tip
// peeks out below the branch (y49-52), like the reference birds.
const TAIL: Layer = { dy: 40, rows: [
  "...................tTTTTt...................",
  "...................tTTTTt...................",
  "...................tTTTTt...................",
  "...................tTTTTt...................",
  "...................tTTTTt...................",
  "...................tTTTTt...................",
  "...................tttttt...................",
  "...................tTTTTt...................",
  "...................tTTTTt...................",
  "...................tttttt...................",
  "....................tTTt....................",
  "....................tTTt....................",
  "....................tttt....................",
] };

// Plump egg-shaped body: widest (34px) around y29-33, tapering softly
// to a round bottom at y43. Wings hug the sides as curved g shapes
// with a white patch; the pale belly fills the middle.
const BODY: Layer = { dy: 21, rows: [
  "................GGGGGGGGGGGG................",
  "..............GGGGGGGGGGGGGGGG..............",
  "............GGGGggggwwwwggggGGGG............",
  "..........GGggggggwwwwwwwwggggggGG..........",
  "........GGggggggwwwwwwwwwwwwggggggGG........",
  ".......GGggggggwwwwwwwwwwwwwwggggggGG.......",
  "......GGggggggwwwwwwwwwwwwwwwwggggggGG......",
  ".....GGgggggggwwwwwwwwwwwwwwwwgggggggGG.....",
  ".....GGgggWWgggwwwwwwwwwwwwwwgggWWgggGG.....",
  ".....GGgggWWgggwwwwwwwwwwwwwwgggWWgggGG.....",
  ".....GGgggWWgggwwwwwwwwwwwwwwgggWWgggGG.....",
  ".....GGggggWWggwwwwwwwwwwwwwwggWWggggGG.....",
  "......GGggggggwwwwwwwwwwwwwwwwggggggGG......",
  "......GGggggggwwwwwwwwwwwwwwwwggggggGG......",
  ".......GGggggggwwwwwwwwwwwwwwggggggGG.......",
  "........GGggggggwwwwwwwwwwwwggggggGG........",
  ".........GGgggggwwwwwwwwwwwwgggggGG.........",
  "..........GGggggwwwwwwwwwwwwggggGG..........",
  "...........GGGgggwwwwwwwwwwgggGGG...........",
  "............GGGggggwwwwwwggggGGG............",
  ".............GGGGggggwwwwggggGG.............",
  "...............GGGGGwwwwGGGGG...............",
  ".................GGGGGGGGGG.................",
] };

// Round head, merged with the body: 24px wide, cheeks and beak low in
// the face, chin tucking into the body's top.
const HEAD: Layer = { dy: 8, rows: [
  "..................YYYYYYYY..................",
  "...............YYYYYYYYYYYYYY...............",
  "............YYYYYYYYYYYYYYYYYYYY............",
  "...........YYYYYYYYYYYYYYYYYYYYYY...........",
  "..........YYYYYYYYYYYYYYYYYYYYYYYY..........",
  "..........YYYYYYYYYYYYYYYYYYYYYYyy..........",
  "..........YYYYYYYYYYYYYYYYYYYYYYyy..........",
  "..........YYYYYYYYYYYYYYYYYYYYYYyy..........",
  "..........YYYYYYYYYYYYYYYYYYYYYYyy..........",
  "..........YYYYYYYYYYYYYYYYYYYYYYyy..........",
  "..........YYOOOOOYYYBBBBYYYOOOOOYy..........",
  "..........YOOOOOOYYYBBBBYYOOOOOOYy..........",
  "..........YYOOOOYYYYBBBYYYYYOOOOyy..........",
  "...........YOOOYYYYYYBBYYYYYYOOOY...........",
  ".............YYYYYYYYbbYYYYYYYY.............",
  "...............YYYYYYYYYYYYYY...............",
] };

// Tidy crest, cheerful pose: ONE smooth swept tuft, rounded outline,
// with two subtle shade separations near the base only.
const CREST_UP: Layer = { dy: 0, rows: [
  ".....................YYY....................",
  "...................YYYYYY...................",
  "..................YYYYYYYY..................",
  ".................YYYYYYYYYY.................",
  ".................YYYYYYYYYYY................",
  "................YYYYYYYYYYYY................",
  "................YYYYyYYYyYYY................",
  "...............YYYYyYYYYyYYY................",
  "...............YYYYYYYYYYYYY................",
  "................YYYYYYYYYYY.................",
] };

// Tidy crest, relaxed pose: the same tuft, lower and more swept back.
const CREST_MID: Layer = { dy: 3, rows: [
  "....................YYYYYYY.................",
  "..................YYYYYYYYYY................",
  ".................YYYYyYYYYyY................",
  "................YYYYYYYYYYYY................",
  "...............YYYYYYYYYYYYY................",
  "...............YYYYYYYYYYYY.................",
] };

// Tidy crest, sleepy pose: the tuft laid flat along the head, one
// smooth cap sweeping back — still combed, never spiky.
const CREST_FLAT: Layer = { dy: 6, rows: [
  "...................YYYYYYYYYYY..............",
  ".................YYYYYYYYYYYY...............",
  "................YYYYYYYYYYYY................",
  ".................YYYYYYYYY..................",
] };

const PERCH: Layer = { dy: 42, rows: [
  "..LL....................................LL..",
  ".lLLL.LL............................L..LLLl.",
  "..LL...l............................l...LL..",
  "..1111111111111111111111111111111111111111..",
  ".222222222222222222222222222222222244222222.",
  ".333333333333333333333333333333333344333333.",
  "....444444444444444444444444444444444444....",
] };

const TOES: Layer = { dy: 44, rows: [
  ".................FF......FF.................",
  "................FFF......FFF................",
  "..................f........f................",
] };

const BOWL: Layer = { dy: 40, rows: [
  ".....SSSSS..................................",
  "....SsSsSsS.................................",
  "...RRRRRRRRR................................",
  "....rrrrrrr.................................",
  ".....rrrrr..................................",
] };

function layerPixels(layer: Layer, palette: Palette): ReactNode[] {
  const out: ReactNode[] = [];
  layer.rows.forEach((row, ry) => {
    const norm = (row + ".".repeat(GRID_W)).slice(0, GRID_W);
    for (let x = 0; x < GRID_W; x++) {
      const ch = norm[x];
      if (!ch || ch === ".") continue;
      const fill = palette[ch];
      if (!fill) continue;
      out.push(
        <rect
          key={`${x}-${ry}`}
          x={x}
          y={layer.dy + ry}
          width={1.03}
          height={1.03}
          fill={fill}
        />,
      );
    }
  });
  return out;
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

const EYE_X = [15, 26];

function openEyes(palette: Palette): ReactNode {
  return (
    <g>
      {EYE_X.map((x0) => (
        <g key={x0}>
          {Array.from({ length: 3 }, (_, dy) =>
            Array.from({ length: 3 }, (_, dx) => (
              <rect
                key={`${dx}-${dy}`}
                x={x0 + dx}
                y={15 + dy}
                width={1.03}
                height={1.03}
                fill={palette.E}
              />
            )),
          )}
          <rect x={x0} y={15} width={1.03} height={1.03} fill={palette.e} />
        </g>
      ))}
    </g>
  );
}

function closedEyes(palette: Palette): ReactNode {
  return (
    <g fill={palette.E}>
      {EYE_X.map((x0) => (
        <g key={x0}>
          <rect x={x0} y={16} width={1.03} height={1.03} />
          <rect x={x0 + 1} y={17} width={1.03} height={1.03} />
          <rect x={x0 + 2} y={17} width={1.03} height={1.03} />
          <rect x={x0 + 3} y={16} width={1.03} height={1.03} />
        </g>
      ))}
    </g>
  );
}

/** Eyes with an occasional blink (open eyes cross-fade to closed briefly). */
function Eyes({
  closed,
  blink,
  palette,
}: {
  closed: boolean;
  blink: boolean;
  palette: Palette;
}) {
  if (closed) return closedEyes(palette);
  if (!blink) return openEyes(palette);
  return (
    <g>
      <g>
        {openEyes(palette)}
        <animate
          attributeName="opacity"
          values="1;1;0;1;1"
          keyTimes="0;0.93;0.955;0.98;1"
          dur="4.6s"
          repeatCount="indefinite"
        />
      </g>
      <g opacity="0">
        {closedEyes(palette)}
        <animate
          attributeName="opacity"
          values="0;0;1;0;0"
          keyTimes="0;0.93;0.955;0.98;1"
          dur="4.6s"
          repeatCount="indefinite"
        />
      </g>
    </g>
  );
}

export type CrestPose = "up" | "mid" | "flat";

/**
 * Full cockatiel on its perch, in a 44 wide x 53 tall local box.
 * The perch branch spans x=0..44 at y=45-48; the tail tip reaches y=52.
 */
export function CockatielGroup({
  crest = "up",
  eyesClosed = false,
  tilt = false,
  fluff = false,
  bowl = false,
  still = false,
  variant = "normal",
}: {
  crest?: CrestPose;
  eyesClosed?: boolean;
  tilt?: boolean;
  fluff?: boolean;
  bowl?: boolean;
  still?: boolean;
  variant?: BirdVariant;
}) {
  const reduced = useReducedMotion();
  const animate = !still && !reduced;
  const palette = PALETTES[variant];
  const crestLayer =
    crest === "up" ? CREST_UP : crest === "mid" ? CREST_MID : CREST_FLAT;
  return (
    <g shapeRendering="crispEdges">
      {/* tail, swaying slowly behind everything */}
      <g>
        {animate && (
          <animateTransform
            attributeName="transform"
            type="rotate"
            values="-2 22 44; 2 22 44; -2 22 44"
            dur="5.4s"
            repeatCount="indefinite"
          />
        )}
        {layerPixels(TAIL, palette)}
      </g>
      {/* perch + seed bowl stay planted */}
      {layerPixels(PERCH, palette)}
      {bowl && layerPixels(BOWL, palette)}
      {layerPixels(TOES, palette)}
      {/* body assembly bobs gently on the perch */}
      <g>
        {animate && (
          <animateTransform
            attributeName="transform"
            type="translate"
            values="0 0; 0 -1.2; 0 0"
            dur="3.8s"
            repeatCount="indefinite"
          />
        )}
        <g transform={fluff ? "translate(-1.1 0) scale(1.05 1)" : undefined}>
          {layerPixels(BODY, palette)}
        </g>
        {/* head assembly: crest + face, with an occasional curious tilt */}
        <g>
          {animate && tilt && (
            <animateTransform
              attributeName="transform"
              type="rotate"
              values="0 22 26; 0 22 26; 7 22 26; 7 22 26; 0 22 26"
              keyTimes="0;0.42;0.55;0.85;1"
              dur="6.5s"
              repeatCount="indefinite"
            />
          )}
          {layerPixels(HEAD, palette)}
          <Eyes closed={eyesClosed} blink={animate && !eyesClosed} palette={palette} />
          <g>
            {animate && (
              <animateTransform
                attributeName="transform"
                type="rotate"
                values="0 22 11; 1.6 22 11; 0 22 11; -1.1 22 11; 0 22 11"
                dur="5s"
                repeatCount="indefinite"
              />
            )}
            {layerPixels(crestLayer, palette)}
          </g>
        </g>
      </g>
    </g>
  );
}

/** Standalone pixel cockatiel head used for round avatars. */
export function CockatielAvatarSVG({
  size = 40,
  variant = "normal",
}: {
  size?: number;
  variant?: BirdVariant;
}) {
  const palette = PALETTES[variant];
  const bg = AVATAR_BG[variant];
  return (
    <svg
      viewBox="6 -1 32 31"
      width={size}
      height={size}
      role="img"
      aria-label="オカメインコ"
      className="block"
      shapeRendering="crispEdges"
      style={{ imageRendering: "pixelated" }}
    >
      <rect x="6" y="-1" width="32" height="31" fill={bg.bg} />
      <circle cx="22" cy="14" r="14.5" fill={bg.disc} />
      {layerPixels(CREST_UP, palette)}
      {layerPixels(HEAD, palette)}
      <Eyes closed={false} blink={false} palette={palette} />
    </svg>
  );
}
