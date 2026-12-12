import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ExternalLink, LogIn, LogOut, Trash2 } from "lucide-react";
import { api } from "./api";
import { kiroku, computeShiftHours, type Job } from "./kirokuStore";
import { ShiftList } from "./Kiroku";
import { ErrorNote, formatMonthLabel, inputCls, labelCls, monthOf, pad, shiftMonth, todayStr, yen } from "./lib";

// 勤怠は、きろくカレンダーの「お仕事」と同じ記録に入る。
// 時給制は出勤打刻で開始時刻を覚えておき、退勤打刻でその日の勤務（開始〜終了・休憩・給与）として保存する。
// 月給制は出勤打刻だけで「出勤した」を記録する（きろくカレンダーと同じ扱い）。
const CLOCK_KEY = "life:clockIn";
const JOB_KEY = "life:lastJob";
type ClockIn = { date: string; jobId: number; start: string };
const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
function readClock(): ClockIn | null {
  try { const v = JSON.parse(localStorage.getItem(CLOCK_KEY) || "null"); return v && v.jobId ? v : null; } catch { return null; }
}

export function AttendanceView({ accent, openTool }: { accent: string; openTool: (id: string) => void }) {
  const qc = useQueryClient();
  const jobsQ = useQuery({ queryKey: ["kiroku", "jobs"], queryFn: () => kiroku.jobs() });
  const jobs = jobsQ.data ?? [];
  const [jobId, setJobId] = useState<number | null>(() => { const v = Number(localStorage.getItem(JOB_KEY)); return v || null; });
  useEffect(() => { if (jobs.length && !jobs.some((j) => j.id === jobId)) setJobId(jobs[0]!.id); }, [jobs, jobId]);
  const job = jobs.find((j) => j.id === jobId) ?? null;
  const [clock, setClock] = useState<ClockIn | null>(readClock);
  const [breakMin, setBreakMin] = useState("0");
  useEffect(() => { if (job) setBreakMin(String(job.defaultBreakMin ?? 0)); }, [job]);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState(() => monthOf(todayStr()));
  const shiftsQ = useQuery({ queryKey: ["kiroku", "shifts", month], queryFn: () => kiroku.monthShifts(month) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["kiroku"] });

  const pickJob = (id: number) => { setJobId(id); try { localStorage.setItem(JOB_KEY, String(id)); } catch { /* noop */ } };
  const setClockSaved = (c: ClockIn | null) => {
    setClock(c);
    try { if (c) localStorage.setItem(CLOCK_KEY, JSON.stringify(c)); else localStorage.removeItem(CLOCK_KEY); } catch { /* noop */ }
  };

  const clockIn = useMutation({
    mutationFn: async (j: Job) => {
      if (j.payType === "monthly") { await kiroku.addShift(todayStr(), j); return "monthly"; }
      setClockSaved({ date: todayStr(), jobId: j.id, start: nowHM() });
      return "hourly";
    },
    onSuccess: (kind) => { setError(null); setMsg(kind === "monthly" ? "出勤を記録しました" : `${nowHM()} に出勤しました`); void refresh(); },
    onError: (e) => setError(e instanceof Error ? e.message : "記録できませんでした"),
  });
  const clockOut = useMutation({
    mutationFn: async () => {
      const c = clock!;
      const j = jobs.find((x) => x.id === c.jobId);
      if (!j) throw new Error("出勤した勤務先が見つかりません");
      const end = nowHM();
      // 出勤と同じ日・同じ分の退勤は日またぎ（24時間）と区別できないので、記録せずに出勤中のままにする
      if (end === c.start && c.date === todayStr()) throw new Error("出勤と同じ時刻です。1分以上たってから退勤を打刻してください（間違えて出勤した場合は「出勤を取り消す」）");
      await kiroku.addShift(c.date, j, c.start, end, Number(breakMin) || 0);
      setClockSaved(null);
      const h = computeShiftHours(c.start, end, Number(breakMin) || 0);
      return `${c.start}〜${end}（${Math.round(h * 10) / 10}時間）を記録しました`;
    },
    onSuccess: (m) => { setError(null); setMsg(m); void refresh(); },
    onError: (e) => setError(e instanceof Error ? e.message : "記録できませんでした"),
  });
  const delShift = useMutation({
    mutationFn: (a: { date: string; index: number }) => kiroku.deleteShift(a.date, a.index),
    onSuccess: () => void refresh(),
  });

  const days = shiftsQ.data ?? [];
  const total = useMemo(() => {
    let pay = 0, hours = 0;
    const monthly = new Map<number, number>();
    for (const d of days) for (const s of d.shifts) {
      if (s.payType === "monthly") monthly.set(s.jobId, s.monthlySalary ?? 0);
      else { pay += s.pay ?? 0; hours += s.hours ?? 0; }
    }
    for (const v of monthly.values()) pay += v;
    return { pay: Math.round(pay), hours: Math.round(hours * 10) / 10 };
  }, [days]);
  const clockJob = clock ? jobs.find((j) => j.id === clock.jobId) : null;

  return (
    <div className="space-y-4">
      {jobsQ.isPending ? (
        <p className="text-sm text-[var(--dim)] text-center py-6">読み込み中…</p>
      ) : jobs.length === 0 ? (
        <section className="hub-card p-4">
          <p className="text-sm text-[var(--dim)] mb-3">勤務先がまだありません。きろくカレンダーの設定で勤務先（時給制・月給制）を登録すると、ここで出勤・退勤を打刻できます。</p>
          <button type="button" className="hub-primary-btn w-full" style={{ background: accent }} onClick={() => openTool("kiroku-calendar")}>きろくカレンダーを開く</button>
        </section>
      ) : (
        <section className="hub-card p-4">
          <label className={labelCls} htmlFor="att-job">勤務先</label>
          <select id="att-job" className={inputCls} value={jobId ?? ""} disabled={!!clock} onChange={(e) => pickJob(Number(e.target.value))}>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>{j.name}（{j.payType === "monthly" ? `月給${yen(j.monthlySalary ?? 0)}` : `時給${yen(j.hourlyWage ?? 0)}`}）</option>
            ))}
          </select>
          {clock && (
            <p className="text-sm mt-3 text-[var(--text-strong)]">
              <span className="font-bold">{clockJob?.name ?? "勤務先"}</span> に {clock.date === todayStr() ? "" : clock.date.slice(5).replace("-", "/") + " "}{clock.start} から出勤中
            </p>
          )}
          {clock && (
            <>
              <label className={labelCls} htmlFor="att-break">休憩（分）</label>
              <input id="att-break" className={inputCls} inputMode="numeric" value={breakMin} onChange={(e) => setBreakMin(e.target.value)} />
            </>
          )}
          <div className="grid grid-cols-2 gap-2 mt-4">
            <button type="button" className="hub-primary-btn flex items-center justify-center gap-1.5" style={{ background: accent }}
              disabled={!job || !!clock || clockIn.isPending} onClick={() => job && clockIn.mutate(job)}>
              <LogIn size={17} /> 出勤打刻
            </button>
            <button type="button" className="hub-primary-btn flex items-center justify-center gap-1.5" style={{ background: accent }}
              disabled={!clock || clockOut.isPending} onClick={() => clockOut.mutate()}>
              <LogOut size={17} /> 退勤打刻
            </button>
          </div>
          {clock && (
            <button type="button" className="text-xs text-[var(--dim)] underline mt-2" onClick={() => setClockSaved(null)}>出勤を取り消す</button>
          )}
          {msg && <p role="status" className="text-xs text-[var(--dim)] mt-2">{msg}</p>}
          <ErrorNote message={error} />
          <p className="hint-text mt-3">打刻はきろくカレンダーの「お仕事」に入り、給与の集計にも反映されます。</p>
        </section>
      )}

      <section className="hub-card p-4">
        <div className="flex items-center justify-between mb-2">
          <button type="button" aria-label="前の月" className="hub-icon-btn" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={20} /></button>
          <h2 className="hub-h2">{formatMonthLabel(month)}の勤務</h2>
          <button type="button" aria-label="次の月" className="hub-icon-btn" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={20} /></button>
        </div>
        {days.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">この月の勤務はありません。</p>
        ) : (
          <>
            <p className="text-sm mb-3"><span className="text-xl font-bold tabular-nums text-[var(--accent-text)]">{yen(total.pay)}</span><span className="text-xs text-[var(--dim)] ml-2">時給制 {total.hours}時間</span></p>
            <div className="space-y-3">
              {days.map((d) => (
                <div key={d.date}>
                  <p className="text-xs font-bold text-[var(--dim)] mb-1">{Number(d.date.slice(5, 7))}/{Number(d.date.slice(8))}</p>
                  <ShiftList shifts={d.shifts} accent={accent} onDelete={(i) => { if (confirm("この勤務の記録を削除しますか？")) delShift.mutate({ date: d.date, index: i }); }} />
                </div>
              ))}
            </div>
          </>
        )}
        <button type="button" onClick={() => openTool("kiroku-calendar")} className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[var(--accent)]">
          シフトの追加・勤務先の設定はきろくカレンダーで <ExternalLink size={12} />
        </button>
      </section>

      <OldStamps />
    </div>
  );
}

/** 以前この画面だけに保存していた打刻（消さずに残す） */
function OldStamps() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["notes", "attendance"], queryFn: () => api.listNotes({ kind: "attendance" }) });
  const del = useMutation({ mutationFn: (id: number) => api.deleteNote({ id }), onSuccess: () => qc.invalidateQueries({ queryKey: ["notes", "attendance"] }) });
  const notes = q.data?.notes ?? [];
  if (notes.length === 0) return null;
  return (
    <details className="hub-card p-4">
      <summary className="text-sm font-bold text-[var(--text-strong)] cursor-pointer">以前の打刻（{notes.length}件）</summary>
      <p className="hint-text mt-2">きろくカレンダーとつなぐ前に、この画面だけに保存していた打刻です。</p>
      <ul className="mt-2 divide-y divide-[var(--border)]">
        {notes.map((n) => {
          const d = new Date(n.createdAt);
          return (
            <li key={n.id} className="flex items-center gap-2 py-2 text-sm">
              <span className="font-bold text-[var(--text-strong)]">{n.title}</span>
              <span className="text-[var(--dim)] tabular-nums">{d.getMonth() + 1}/{d.getDate()} {pad(d.getHours())}:{pad(d.getMinutes())}</span>
              {n.body && <span className="text-[var(--dim)] truncate">{n.body}</span>}
              <button type="button" aria-label="打刻を削除" className="ml-auto text-[var(--dim)] p-1" onClick={() => { if (confirm("この打刻を削除しますか？")) del.mutate(n.id); }}><Trash2 size={15} /></button>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
