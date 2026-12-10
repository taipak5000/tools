// Flat pixel-art "living snapshot" banner for the Home hero.
//
// NOT a room diorama: no ceiling, no perspective floor, no room corner.
// The camera sits at eye level, front-on and close — one flat wall
// behind, chunky pixel props layered on it, a thin floor strip at the
// bottom, and the cockatiel mascot LARGE in the frame, standing on its
// perch (a hanging swing in the morning, a desk stand at the desk, a
// floor stand at home / at night).
//
// The scene changes with the time of day (and can be overridden from
// the scene pill in Home): 朝の支度 / デスク / おうち / おやすみ. The
// bird "acts" through its crest and eyes: crest up and whistling in
// the morning, head tilted at the desk, crest mid and fluffed in the
// evening, crest flat with closed eyes asleep at night.

import { CockatielGroup, type BirdVariant } from "./Character";

export type SceneId = "morning" | "desk" | "home" | "night";

export const SCENE_OPTIONS: { id: SceneId; label: string }[] = [
  { id: "morning", label: "朝の支度" },
  { id: "desk", label: "デスク" },
  { id: "home", label: "おうち" },
  { id: "night", label: "おやすみ" },
];

export function sceneForHour(hour: number): SceneId {
  if (hour >= 5 && hour < 10) return "morning";
  if (hour >= 10 && hour < 17) return "desk";
  if (hour >= 17 && hour < 23) return "home";
  return "night";
}

export function sceneLabel(id: SceneId): string {
  return SCENE_OPTIONS.find((s) => s.id === id)?.label ?? "おうち";
}

const BOOK_COLORS = [
  "#b45a5a", "#5b7fa6", "#69966b", "#d9a94e", "#8371a8", "#c97f4e",
  "#5f8f8a", "#a85d7d", "#7d94b8", "#c2b280",
];

/** A row of chunky pixel books starting at (x, baselineY). */
function BookRow({
  x,
  y,
  widths,
  seed = 0,
}: {
  x: number;
  y: number;
  widths: number[];
  seed?: number;
}) {
  let cx = x;
  return (
    <g>
      {widths.map((w, i) => {
        const bx = cx;
        cx += w + 3;
        const h = 26 + ((i * 7 + seed * 3) % 3) * 5;
        const color = BOOK_COLORS[(i + seed) % BOOK_COLORS.length] as string;
        return (
          <g key={i}>
            <rect x={bx} y={y - h} width={w} height={h} fill={color} />
            <rect x={bx} y={y - h + 4} width={w} height={4} fill="#ffffff" opacity="0.35" />
            <rect x={bx + 2} y={y - 12} width={w - 4} height={4} fill="#ffffff" opacity="0.3" />
          </g>
        );
      })}
    </g>
  );
}

/** Stepped pixel sun (blocky circle made of rects). */
function PixelSun({ cx, cy, r, color }: { cx: number; cy: number; r: number; color: string }) {
  const s = r / 2;
  return (
    <g fill={color}>
      <rect x={cx - s} y={cy - r} width={r} height={r * 2} />
      <rect x={cx - r} y={cy - s} width={r * 2} height={r} />
      <rect x={cx - r + s / 2} y={cy - r + s / 2} width={r * 2 - s} height={r * 2 - s} />
    </g>
  );
}

/** Small stepped cloud. */
function PixelCloud({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  const u = 6 * scale;
  return (
    <g fill="#ffffff">
      <rect x={x} y={y} width={u * 5} height={u} />
      <rect x={x + u} y={y - u} width={u * 3} height={u} />
      <rect x={x - u} y={y + u * 0.9} width={u * 6} height={u * 0.7} opacity="0.85" />
    </g>
  );
}

/** A pixel eighth note (♪) — the cockatiel's morning whistle. */
function PixelNote({
  x,
  y,
  color,
  delay = "0s",
}: {
  x: number;
  y: number;
  color: string;
  delay?: string;
}) {
  return (
    <g className="note-float" style={{ animationDelay: delay }} fill={color}>
      <rect x={x} y={y + 11} width={8} height={5.5} />
      <rect x={x + 6} y={y} width={2.6} height={13} />
      <rect x={x + 8.6} y={y} width={5.5} height={3.6} />
      <rect x={x + 8.6} y={y + 3.6} width={3.6} height={3} />
    </g>
  );
}

function Zzz({ x, y }: { x: number; y: number }) {
  return (
    <g fill="#9fb6ff" fontFamily="var(--font-dot)" aria-hidden>
      <text x={x} y={y} fontSize="17" className="zzz-float">Z</text>
      <text x={x + 18} y={y - 16} fontSize="22" className="zzz-float" style={{ animationDelay: "0.7s" }}>Z</text>
      <text x={x + 42} y={y - 38} fontSize={28} className="zzz-float" style={{ animationDelay: "1.4s" }}>Z</text>
    </g>
  );
}

// Bird placement: sprite is 44x53, drawn at scale 3 → 132x159.
// Perch branch lands at y = ty + 135 .. ty + 144; tail tip at ty + 156.
const BIRD = {
  morning: { tx: 258, ty: 54 }, // perch 189..198, on the swing
  desk: { tx: 96, ty: 30 }, // perch 165..174, on the desk stand
  home: { tx: 262, ty: 52 }, // perch 187..196, on the floor stand
  night: { tx: 262, ty: 52 }, // same stand, asleep
} as const;

export function RoomScene({
  charName,
  scene,
  hour,
  variant = "normal",
  onBirdTap,
}: {
  charName: string;
  scene: SceneId;
  hour: number;
  variant?: BirdVariant;
  onBirdTap?: () => void;
}) {
  const evening = scene === "home" && hour >= 17;
  const bird = BIRD[scene];

  // ---- per-scene palette (flat colours only) ----
  const wall =
    scene === "night"
      ? "#263354"
      : scene === "morning"
        ? "#f6dfba"
        : scene === "desk"
          ? "#e9dfc9"
          : evening
            ? "#e3ac76"
            : "#f3e3cf";
  const floor =
    scene === "night"
      ? "#1b2745"
      : scene === "morning"
        ? "#d99e5f"
        : scene === "desk"
          ? "#c49a67"
          : evening
            ? "#bd7f4a"
            : "#cfa06e";
  const baseboard = scene === "night" ? "#141d36" : "#a8743c";

  return (
    <svg
      viewBox="0 0 480 270"
      className="w-full h-auto block"
      role="img"
      aria-label={`${charName}の様子`}
      shapeRendering="crispEdges"
    >
      {/* ======== one flat wall + thin floor strip ======== */}
      <rect x="0" y="0" width="480" height="270" fill={wall} />
      {/* faint pixel dot texture on the wall */}
      <g fill="#ffffff" opacity={scene === "night" ? 0.05 : 0.10}>
        {Array.from({ length: 12 }, (_, i) => (i * 43 + 18) % 480).map((x, i) => (
          <rect key={i} x={x} y={((i * 67) % 200) + 12} width="5" height="5" />
        ))}
      </g>
      <rect x="0" y="234" width="480" height="5" fill={baseboard} />
      <rect x="0" y="239" width="480" height="31" fill={floor} />
      <rect x="0" y="239" width="480" height="4" fill="#000000" opacity="0.10" />

      {scene === "morning" && (
        <g>
          {/* window with morning sun, left */}
          <polygon points="30,180 150,180 196,270 8,270" fill="#ffedb0" opacity="0.35" />
          <rect x="18" y="24" width="136" height="152" fill="#fffdf6" />
          <rect x="26" y="32" width="120" height="136" fill="#bfe0f2" />
          <rect x="26" y="118" width="120" height="50" fill="#ffe9b8" />
          <PixelSun cx={62} cy={66} r={17} color="#ffd94d" />
          <PixelCloud x={92} y={58} scale={0.9} />
          <PixelCloud x={44} y={104} scale={0.7} />
          <rect x="80" y="32" width="6" height="136" fill="#fffdf6" />
          <rect x="26" y="96" width="120" height="6" fill="#fffdf6" />
          {/* curtains */}
          <rect x="18" y="24" width="16" height="152" fill="#f2a7b8" />
          <rect x="22" y="24" width="4" height="152" fill="#dd8296" />
          <rect x="138" y="24" width="16" height="152" fill="#f2a7b8" />
          <rect x="146" y="24" width="4" height="152" fill="#dd8296" />
          <rect x="12" y="172" width="148" height="8" fill="#e8dcc4" />
          {/* small plant on the sill */}
          <rect x="122" y="156" width="16" height="12" fill="#c96f6f" />
          <rect x="126" y="144" width="8" height={12} fill="#69966b" />
          <rect x="118" y="148" width={6} height={8} fill="#69966b" />
          <rect x="136" y="148" width={6} height={8} fill="#69966b" />
          {/* low book stack + slippers on the floor */}
          <rect x="176" y="216" width="46" height="10" fill="#5b7fa6" />
          <rect x="180" y="206" width="40" height="10" fill="#b45a5a" />
          <rect x="184" y="197" width="32" height="9" fill="#69966b" />
          <g fill="#e58aa5">
            <rect x="238" y="248" width="26" height="9" />
            <rect x="270" y="252" width="26" height="9" />
          </g>
          {/* hanging plant near the top centre (kept clear of the
              date/time overlay at the top-right) */}
          <rect x="188" y="0" width="36" height="18" fill="#b4694e" />
          <g fill="#5d8a5f">
            <rect x="194" y="18" width="6" height="26" />
            <rect x="206" y="18" width="6" height={38} />
            <rect x="216" y="18" width="6" height={22} />
            <rect x="190" y="38" width="10" height="6" />
            <rect x="202" y="50" width="10" height="6" />
          </g>
          {/* swing ropes for the perch */}
          <rect x={bird.tx + 22} y="0" width="3.5" height={bird.ty + 137} fill="#a8743c" />
          <rect x={bird.tx + 106} y="0" width="3.5" height={bird.ty + 137} fill="#a8743c" />
          <rect x={bird.tx + 19} y={bird.ty + 130} width="10" height="7" fill="#8a5a34" />
          <rect x={bird.tx + 103} y={bird.ty + 130} width="10" height="7" fill="#8a5a34" />
          {/* soft shadow under the swinging perch */}
          <ellipse cx={bird.tx + 66} cy="247" rx="82" ry="6" fill="#000000" opacity="0.08" />
          {/* whistled notes by her head */}
          <PixelNote x={232} y={62} color="#d97642" />
          <PixelNote x={210} y={94} color="#c9556e" delay="1.1s" />
        </g>
      )}

      {scene === "desk" && (
        <g>
          {/* wall clock */}
          <rect x="278" y="22" width="46" height="46" fill="#fffdf6" />
          <rect x="284" y="28" width="34" height="34" fill="#fdf6ec" />
          <rect x="299" y="34" width="4" height="13" fill="#43484f" />
          <rect x="299" y="43" width="11" height="4" fill="#43484f" />
          {/* small poster, left wall */}
          <rect x="22" y="26" width="58" height="74" fill="#fffdf5" />
          <rect x="28" y="32" width="46" height="62" fill="#a8cdea" />
          <rect x="28" y="72" width="46" height="22" fill="#7d9bb5" />
          <polygon points="28,78 44,58 56,74 64,64 74,78 74,94 28,94" fill="#5f83a3" />
          <rect x="30" y="22" width="14" height="7" fill="#f6e3a1" />
          <rect x="62" y="22" width="14" height="7" fill="#f6e3a1" />
          {/* memo notes pinned near the desk */}
          <rect x="404" y="36" width="24" height="24" fill="#fdf6ec" />
          <rect x="408" y="42" width="16" height="3" fill="#b8c2cc" />
          <rect x="408" y="49" width="16" height="3" fill="#b8c2cc" />
          <rect x="414" y="32" width="5" height="5" fill="#e0232e" />
          <rect x="434" y="52" width="24" height="24" fill="#fdeede" />
          <rect x="438" y="58" width="16" height="3" fill="#b8c2cc" />
          <rect x="438" y="65" width="11" height="3" fill="#b8c2cc" />
          <rect x="444" y="48" width="5" height="5" fill="#6aa6c9" />
          {/* desk top spanning the bottom right */}
          <rect x="120" y="205" width="360" height="10" fill="#9c6b3f" />
          <rect x="120" y="215" width="360" height="5" fill="#7d5230" />
          <rect x="132" y="220" width="10" height="19" fill="#7d5230" />
          <rect x="458" y="220" width="10" height="19" fill="#7d5230" />
          {/* perch stand on the desk (pole + base under the bird) */}
          <rect x={bird.tx + 63} y={bird.ty + 144} width="6" height={205 - (bird.ty + 144)} fill="#8a5a34" />
          <rect x={bird.tx + 49} y="200" width="34" height="5" fill="#7c4f2c" />
          {/* monitor with a simple waveform */}
          <rect x="308" y="112" width="106" height="78" fill="#2e333b" />
          <rect x="316" y="120" width="90" height="62" fill="#1d2733" />
          <polyline
            points="320,151 336,151 344,132 354,170 362,151 378,151 386,140 394,151 404,151"
            fill="none"
            stroke="#7ee2a8"
            strokeWidth="3"
          />
          <rect x="352" y="190" width="18" height="12" fill="#2e333b" />
          <rect x="336" y="200" width="50" height="4" fill="#2e333b" />
          {/* keyboard */}
          <rect x="318" y="222" width="94" height="13" fill="#ece7db" />
          <g fill="#c9c2b2">
            {[322, 334, 346, 358, 370, 382, 394].map((x) => (
              <rect key={x} x={x} y="226" width="8" height="5" />
            ))}
          </g>
          {/* book stack + pen cup + plant on the desk */}
          <rect x="248" y="193" width="34" height="12" fill="#8371a8" />
          <rect x="252" y="182" width="28" height="11" fill="#b45a5a" />
          <rect x="428" y="177" width="18" height="28" fill="#6a8fc7" />
          <rect x="432" y="163" width="4" height="16" fill="#e0232e" />
          <rect x="439" y="160" width="4" height="19" fill="#d9a94e" />
          <rect x="452" y="187" width="20" height="18" fill="#b4694e" />
          <rect x="458" y="171" width="8" height="18" fill="#69966b" />
          <rect x="450" y="177" width="7" height="12" fill="#69966b" />
          <rect x="466" y="177" width="7" height="12" fill="#69966b" />
        </g>
      )}

      {scene === "home" && (
        <g>
          {/* poster above the bed */}
          <rect x="36" y="26" width="66" height="82" fill="#fffdf5" />
          <rect x="42" y="32" width="54" height="70" fill={evening ? "#7f9cc4" : "#bcd8ee"} />
          <PixelSun cx={82} cy={48} r={9} color={evening ? "#f7f1da" : "#f2c14e"} />
          <polygon points="42,102 62,72 76,90 86,78 96,92 96,102" fill="#5f83a3" />
          <rect x="40" y="21" width="15" height="8" fill="#f6e3a1" opacity="0.9" />
          <rect x="84" y="21" width="15" height="8" fill="#f6e3a1" opacity="0.9" />
          {/* guitar hanging on the wall */}
          <g transform="rotate(-16 152 62)">
            <rect x="148" y="8" width="8" height="52" fill="#8a5a34" />
            <rect x="145" y="2" width="14" height="10" fill="#6e4525" />
            <rect x="132" y="56" width="40" height="34" fill="#c96f4e" />
            <rect x="128" y="64" width="48" height="26" fill="#c96f4e" />
            <rect x="146" y="68" width="12" height="12" fill="#5d3a22" />
          </g>
          {/* bed, left — flat side view */}
          <rect x="10" y="140" width="14" height="100" fill="#8a5a34" />
          <rect x="7" y="132" width="20" height="12" fill="#a3743f" />
          <rect x="12" y="216" width="192" height="12" fill="#d9c8ae" />
          <rect x="12" y="198" width="192" height="20" fill="#fbf7ee" />
          <rect x="18" y="226" width="10" height="12" fill="#8a5a34" />
          <rect x="188" y="226" width="10" height="12" fill="#8a5a34" />
          {/* pillow + blue blanket */}
          <rect x="20" y="180" width="54" height="20" fill="#ffffff" />
          <rect x="20" y="194" width="54" height="6" fill="#e8eef4" />
          <rect x="86" y="188" width="118" height="30" fill="#6a8fc7" />
          <rect x="86" y="188" width="118" height="7" fill="#8fb0da" />
          <g fill="#ffffff" opacity="0.5">
            <rect x="100" y="202" width="6" height="6" />
            <rect x="126" y="206" width="6" height="6" />
            <rect x="152" y="202" width="6" height="6" />
            <rect x="178" y="206" width="6" height="6" />
          </g>
          {/* plush on the bed */}
          <g fill="#f3c6d3">
            <rect x="164" y="164" width="6" height="12" />
            <rect x="178" y="164" width="6" height="12" />
            <rect x="160" y="174" width="28" height="16" />
          </g>
          <rect x="170" y="180" width="3" height="3" fill="#43484f" />
          <rect x="179" y="180" width="3" height="3" fill="#43484f" />
          {/* side table + lamp (lit in the evening) */}
          {evening && <circle cx="233" cy="150" r="46" fill="#ffd98a" opacity="0.35" />}
          <rect x="212" y="200" width="46" height="8" fill="#9c6b3f" />
          <rect x="218" y="208" width="7" height="30" fill="#7d5230" />
          <rect x="245" y="208" width="7" height="30" fill="#7d5230" />
          <rect x="230" y="168" width="6" height="32" fill="#6b4a2c" />
          <polygon points="216,168 250,168 243,140 223,140" fill={evening ? "#ffd98a" : "#f6e8d8"} />
          <rect x="229" y="152" width="8" height="8" fill={evening ? "#ffca55" : "#e8dcc4"} />
          {/* bookshelf cropped by the right edge */}
          <rect x="438" y="60" width="62" height="178" fill="#8a5a34" />
          <rect x="446" y="68" width="54" height="162" fill="#6d4c2c" />
          {[112, 158, 204].map((y) => (
            <rect key={y} x="444" y={y} width="56" height="7" fill="#8a5a34" />
          ))}
          <BookRow x={449} y={112} widths={[9, 11, 8, 10]} seed={1} />
          <BookRow x={449} y={158} widths={[10, 8, 11, 9]} seed={4} />
          <BookRow x={449} y={204} widths={[8, 10, 9, 11]} seed={7} />
          <rect x="449" y="212" width="30" height="18" fill="#7d9bb5" />
          <rect x="454" y="206" width="8" height="8" fill="#69966b" />
          <rect x="464" y="204" width="8" height="10" fill="#69966b" />
          {/* floor perch stand under the bird */}
          <ellipse cx={bird.tx + 66} cy="245" rx="72" ry="5" fill="#000000" opacity="0.08" />
          <rect x={bird.tx + 63} y={bird.ty + 144} width="6" height={239 - (bird.ty + 144)} fill="#8a5a34" />
          <rect x={bird.tx + 40} y="236" width="52" height="5" fill="#7c4f2c" />
          <rect x={bird.tx + 44} y="241" width="10" height="4" fill="#7c4f2c" />
          <rect x={bird.tx + 78} y="241" width="10" height="4" fill="#7c4f2c" />
        </g>
      )}

      {scene === "night" && (
        <g>
          {/* stars on the dark wall */}
          <g fill="#ffe9a8">
            {[
              [30, 30], [150, 24], [214, 46], [292, 28], [330, 70],
              [452, 150], [410, 196], [120, 96], [452, 40], [36, 190],
            ].map(([x, y], i) => (
              <rect key={i} x={x} y={y} width={i % 3 === 0 ? 7 : 5} height={i % 3 === 0 ? 7 : 5} opacity={0.55 + (i % 3) * 0.2} />
            ))}
          </g>
          {/* window with the moon, left */}
          <rect x="20" y="18" width="92" height="110" fill="#3c4c74" />
          <rect x="27" y="25" width="78" height="96" fill="#1c2745" />
          <circle cx="84" cy="48" r="14" fill="#f7f1da" />
          <circle cx="92" cy="43" r="12" fill="#1c2745" />
          <g fill="#ffffff">
            <rect x="36" y="40" width="5" height="5" />
            <rect x="44" y="76" width="4" height="4" />
            <rect x="82" y="96" width="5" height="5" />
            <rect x="34" y="104" width="4" height="4" />
          </g>
          <rect x="63" y="25" width="5" height="96" fill="#3c4c74" />
          <rect x="27" y="70" width="78" height="5" fill="#3c4c74" />
          {/* floor perch stand under the bird, in shadow colours */}
          <ellipse cx={bird.tx + 66} cy="245" rx="72" ry="5" fill="#000000" opacity="0.25" />
          <rect x={bird.tx + 63} y={bird.ty + 144} width="6" height={239 - (bird.ty + 144)} fill="#4a3826" />
          <rect x={bird.tx + 40} y="236" width="52" height="5" fill="#3c2d1f" />
          <rect x={bird.tx + 44} y="241" width="10" height="4" fill="#3c2d1f" />
          <rect x={bird.tx + 78} y="241" width="10" height="4" fill="#3c2d1f" />
          <Zzz x={bird.tx - 16} y={96} />
        </g>
      )}

      {/* ======== the cockatiel, large and close, on its perch ======== */}
      <g transform={`translate(${bird.tx} ${bird.ty}) scale(3)`}>
        {scene === "morning" ? (
          <CockatielGroup crest="up" bowl variant={variant} />
        ) : scene === "desk" ? (
          <CockatielGroup crest="up" tilt variant={variant} />
        ) : scene === "home" ? (
          <CockatielGroup crest="mid" fluff variant={variant} />
        ) : (
          <CockatielGroup crest="flat" eyesClosed fluff still variant={variant} />
        )}
      </g>
      {/* tapping the bird cycles her colour variant */}
      {onBirdTap && (
        <rect
          x={bird.tx}
          y={bird.ty}
          width={132}
          height={160}
          fill="transparent"
          onClick={onBirdTap}
          style={{ cursor: "pointer" }}
        >
          <title>オカメちゃんの色を変える</title>
        </rect>
      )}

      {/* soft darkening at the very edges so overlays stay readable */}
      {scene === "night" && (
        <rect x="0" y="0" width="480" height="270" fill="#0d1730" opacity="0.12" pointerEvents="none" />
      )}
    </svg>
  );
}
