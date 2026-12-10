import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Pill } from "lucide-react";
import { kiroku, medStatusForDay, timingStatus, type MedStatus } from "./kirokuStore";
import { ErrorNote, PrimaryButton, inputCls, yen } from "./lib";

const NEXT: Record<string, MedStatus | null> = { none: "taken", taken: "skipped", skipped: null };
const LABEL: Record<string, string> = { none: "未記録", taken: "飲んだ", skipped: "飲まなかった" };
const COLOR: Record<string, string> = { none: "var(--pill)", taken: "#34a36b", skipped: "#d9534f" };

export function useKirokuDay(date: string) {
  return useQuery({ queryKey: ["kiroku", date], queryFn: () => kiroku.getDay(date) });
}

/** 服薬チェック（ホームと日記で共用） */
export function MedChecks({ date, compact = false }: { date: string; compact?: boolean }) {
  const q = useKirokuDay(date);
  const qc = useQueryClient();
  const mut = useMutation({
    mutationFn: (a: { medId: number; timingId: string | null; status: MedStatus | null }) =>
      kiroku.setMed(date, a.medId, a.timingId, a.status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["kiroku"] }),
  });
  const d = q.data;
  if (!d || d.meds.length === 0) {
    return compact ? null : <p className="text-sm text-[var(--dim)]">お薬はまだ登録されていません。きろくカレンダーの設定から登録できます。</p>;
  }
  const btn = (key: string, label: string, st: MedStatus | null, onClick: () => void) => {
    const k = st ?? "none";
    return (
      <button key={key} type="button" onClick={onClick} disabled={mut.isPending}
        aria-label={`${label}：${LABEL[k]}`}
        className="rounded-full px-3 py-1 text-xs font-bold"
        style={{ background: COLOR[k], color: k === "none" ? "var(--dim)" : "#fff" }}>
        {label}{k === "none" ? "" : k === "taken" ? " ✓" : " ✕"}
      </button>
    );
  };
  return (
    <ul className="space-y-2.5">
      {d.meds.map((m) => (
        <li key={m.id}>
          <div className="flex items-center gap-2 mb-1">
            <Pill size={14} className="text-[var(--dim)] shrink-0" />
            <span className="text-sm font-bold text-[var(--text-strong)] truncate">{m.name}</span>
            {m.daysLeft !== null && (
              <span className="text-[11px] ml-auto shrink-0" style={{ color: m.daysLeft <= 7 ? "#d9534f" : "var(--dim)", fontWeight: m.daysLeft <= 7 ? 700 : 400 }}>
                残り{m.currentStock}{m.unit ?? ""}・あと{Math.max(0, m.daysLeft)}日
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 pl-5">
            {m.timings?.length
              ? m.timings.map((t) => {
                  const st = timingStatus(d.entry, m.id, t.id);
                  return btn(t.id, t.label, st, () => mut.mutate({ medId: m.id, timingId: t.id, status: NEXT[st ?? "none"] ?? null }));
                })
              : [(() => {
                  const st = medStatusForDay(d.entry, m.id);
                  return btn("day", "服薬", st, () => mut.mutate({ medId: m.id, timingId: null, status: NEXT[st ?? "none"] ?? null }));
                })()]}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** 日記の「お薬・メモ」タブ：きろくカレンダーのその日の記録 */
export function KirokuTab({ date, accent, openTool }: { date: string; accent: string; openTool: (id: string) => void }) {
  const q = useKirokuDay(date);
  const qc = useQueryClient();
  const d = q.data;
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => { setNote(d?.entry?.note ?? ""); }, [d?.entry?.note, date]);
  const save = useMutation({
    mutationFn: () => kiroku.setNote(date, note),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["kiroku"] }); setSaved(true); setTimeout(() => setSaved(false), 1500); },
  });
  if (q.isPending) return <p className="text-sm text-[var(--dim)] text-center py-6">読み込み中…</p>;
  if (!d?.exists) {
    return (
      <section className="hub-card p-4">
        <p className="text-sm text-[var(--dim)] mb-3">きろくカレンダーをまだ使っていません。一度開くと、服薬・メモ・シフトがここにも出ます。</p>
        <PrimaryButton color={accent} onClick={() => openTool("kiroku-calendar")}>きろくカレンダーを開く</PrimaryButton>
      </section>
    );
  }
  const shifts = d.entry?.shifts ?? [];
  const extras = (d.entry?.extraNotes ?? []).filter((n) => n.text.trim());
  return (
    <div className="space-y-4">
      <section className="hub-card p-4">
        <h2 className="font-mincho font-bold text-[var(--text-strong)] mb-3">お薬</h2>
        <MedChecks date={date} />
      </section>

      <section className="hub-card p-4">
        <h2 className="font-mincho font-bold text-[var(--text-strong)] mb-2">メモ</h2>
        <textarea aria-label="きろくカレンダーのメモ" className={`${inputCls} min-h-24`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="その日のメモ" />
        <ErrorNote message={save.error ? "保存できませんでした" : null} />
        <PrimaryButton color={accent} disabled={save.isPending || note === (d.entry?.note ?? "")} onClick={() => save.mutate()}>
          {saved ? "保存しました" : "メモを保存"}
        </PrimaryButton>
        {extras.map((n) => (
          <p key={n.id} className="text-sm text-[var(--text)] whitespace-pre-wrap border-t border-[var(--border)] mt-3 pt-3">{n.text}</p>
        ))}
        {d.media.length > 0 && (
          <div className="grid grid-cols-3 gap-1.5 mt-3">
            {d.media.map((m) => (
              <figure key={m.id} className="m-0">
                {m.type === "video"
                  ? <video src={m.url} className="w-full aspect-square object-cover rounded-xl" controls playsInline />
                  : <img src={m.url} alt={m.caption} className="w-full aspect-square object-cover rounded-xl" />}
                {m.caption && <figcaption className="text-[11px] text-[var(--dim)] truncate mt-0.5">{m.caption}</figcaption>}
              </figure>
            ))}
          </div>
        )}
      </section>

      {shifts.length > 0 && (
        <section className="hub-card p-4">
          <h2 className="font-mincho font-bold text-[var(--text-strong)] mb-2">お仕事</h2>
          <ul className="space-y-1.5">
            {shifts.map((s, i) => (
              <li key={i} className="flex items-center gap-2 text-sm">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.color || accent }} />
                <span className="font-bold text-[var(--text-strong)]">{s.jobName}</span>
                <span className="text-[var(--dim)]">{s.payType === "monthly" ? "出勤" : `${s.start ?? ""}〜${s.end ?? ""}`}</span>
                {s.payType !== "monthly" && s.pay ? <span className="ml-auto font-dot">{yen(Math.round(s.pay))}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      <button type="button" onClick={() => openTool("kiroku-calendar")}
        className="w-full hub-card p-3 flex items-center justify-center gap-1.5 text-sm font-bold text-[var(--dim)]">
        写真の追加・シフト・給与はきろくカレンダーで <ExternalLink size={14} />
      </button>
    </div>
  );
}
