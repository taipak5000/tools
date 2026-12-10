import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";

// 配布タイマー（teiki-oshirase/）の状態を localStorage から読んで、ホームに残り時間を出す。
// 書き換えはしない（タイマー本体が自分の状態を持っているため）。
export const TIMER_KEY = "haifu-timer-v2";
type T = { id: string; name: string; minutes: number; seconds: number; interval: number; color: string; running: boolean; phase: "idle" | "wait" | "collect"; phaseEnd: number };

export function readTimers(): T[] {
  try { return (JSON.parse(localStorage.getItem(TIMER_KEY) || "null")?.timers ?? []) as T[]; } catch { return []; }
}
export const anyTimerRunning = () => readTimers().some((t) => t.running);

// 本体が閉じていた間の分も、本体と同じ規則で今の段階まで進めて表示する
function project(t: T, now: number) {
  const wait = Math.max(1000, t.minutes * 60000 + t.seconds * 1000);
  const iv = Math.max(0, t.interval) * 1000;
  let phase = t.phase, end = t.phaseEnd, guard = 0;
  while (now >= end && guard++ < 10000) {
    if (phase === "wait") { if (iv > 0) { phase = "collect"; end += iv; } else end += wait; }
    else if (phase === "collect") { phase = "wait"; end += wait; }
    else break;
  }
  return { phase, end };
}
const pad = (n: number) => String(n).padStart(2, "0");
function fmt(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

export function TimerCard({ accent, openTool }: { accent: string; openTool: (id: string) => void }) {
  const [now, setNow] = useState(Date.now());
  const [timers, setTimers] = useState(readTimers);
  useEffect(() => {
    const id = setInterval(() => { setNow(Date.now()); setTimers(readTimers()); }, 1000);
    return () => clearInterval(id);
  }, []);
  const running = timers.filter((t) => t.running);
  if (running.length === 0) return null;
  return (
    <section>
      <h2 className="font-dot text-base mb-2 px-1" style={{ color: accent }}>配布タイマー</h2>
      <button type="button" onClick={() => openTool("teiki-oshirase")} className="hub-card p-4 w-full text-left space-y-2">
        {running.map((t, i) => {
          const p = project(t, now);
          const collect = p.phase === "collect";
          return (
            <div key={t.id} className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: t.color }} />
              <span className="flex-1 min-w-0 text-sm font-bold text-[var(--text-strong)] truncate">{t.name.trim() || `配布 ${i + 1}`}</span>
              <span className="text-xs shrink-0" style={{ color: collect ? "#d9534f" : "var(--dim)", fontWeight: collect ? 700 : 400 }}>
                {collect ? "配布中・あと" : "次の配布まで"}
              </span>
              <span className="font-dot text-base text-[var(--text-strong)] shrink-0 tabular-nums">{fmt(p.end - now)}</span>
            </div>
          );
        })}
        <span className="flex items-center gap-1 text-[11px] text-[var(--dim)] pt-1">
          タイマーは裏で動いていて、時間になるとチャイムと通知で知らせます <ExternalLink size={11} />
        </span>
      </button>
    </section>
  );
}
