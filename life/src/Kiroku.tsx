import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Pill } from "lucide-react";
import { kiroku, medStatusForDay, timingStatus, type MedStatus, type MediaInfo, type Shift } from "./kirokuStore";
import { ErrorNote, PrimaryButton, inputCls, yen } from "./lib";
import { migrateRecords } from "./api";

const NEXT: Record<string, MedStatus | null> = { none: "taken", taken: "skipped", skipped: null };
const LABEL: Record<string, string> = { none: "未記録", taken: "飲んだ", skipped: "飲まなかった" };
// きろくカレンダーの服薬ボタンと同じ色（服薬した＝緑、しなかった＝灰）
const STYLE: Record<string, { background: string; borderColor: string; color: string }> = {
  none: { background: "var(--bg)", borderColor: "var(--border)", color: "var(--text)" },
  taken: { background: "var(--med-taken-bg)", borderColor: "var(--med-taken)", color: "var(--med-taken)" },
  skipped: { background: "var(--med-skipped-bg)", borderColor: "var(--med-skipped)", color: "var(--med-skipped)" },
};

export function useKirokuDay(date: string) {
  return useQuery({
    queryKey: ["kiroku", date],
    queryFn: async () => {
      // 以前の日記の「記録」が残っていれば、先にきろくカレンダーの追加メモへ移してから読む
      await migrateRecords().catch(() => { /* 移せなければ次の機会に */ });
      return kiroku.getDay(date);
    },
  });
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
        className="rounded-full px-3.5 py-1.5 text-[13px] border"
        style={STYLE[k]}>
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
              <span className="text-[11px] ml-auto shrink-0" style={{ color: m.daysLeft <= 7 ? "var(--shift-color)" : "var(--dim)", fontWeight: m.daysLeft <= 7 ? 700 : 400 }}>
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

/** 日記の「記録」タブ：きろくカレンダーのその日の記録（お薬・メモ・写真・お仕事）をここで読み書きする */
export function KirokuTab({ date, accent, openTool }: { date: string; accent: string; openTool: (id: string) => void }) {
  const q = useKirokuDay(date);
  const qc = useQueryClient();
  const d = q.data;
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(false);
  const [adding, setAdding] = useState(false);
  useEffect(() => { setNote(d?.entry?.note ?? ""); }, [d?.entry?.note, date]);
  const refresh = () => qc.invalidateQueries({ queryKey: ["kiroku"] });
  const save = useMutation({
    mutationFn: () => kiroku.setNote(date, note),
    onSuccess: () => { void refresh(); setSaved(true); setTimeout(() => setSaved(false), 1500); },
  });
  if (q.isPending) return <p className="text-sm text-[var(--dim)] text-center py-6">読み込み中…</p>;
  const shifts = d?.entry?.shifts ?? [];
  const extras = d?.entry?.extraNotes ?? [];
  const media = d?.media ?? [];
  const mediaOf = (noteId: string | null) => media.filter((m) => (m.noteId ?? null) === noteId);
  return (
    <div className="space-y-4">
      <section className="hub-card p-4">
        <h2 className="hub-h2 mb-3">お薬</h2>
        <MedChecks date={date} />
      </section>

      <section className="hub-card p-4">
        <h2 className="hub-h2 mb-2">メモ・写真</h2>
        <textarea aria-label="その日のメモ" className={`${inputCls} min-h-24`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="その日のメモ" />
        <ErrorNote message={save.error ? "保存できませんでした" : null} />
        <PrimaryButton color={accent} disabled={save.isPending || note === (d?.entry?.note ?? "")} onClick={() => save.mutate()}>
          {saved ? "保存しました" : "メモを保存"}
        </PrimaryButton>
        <MediaGrid list={mediaOf(null)} />
        {extras.map((n) => (
          <ExtraNote key={n.id} date={date} id={n.id} text={n.text} media={mediaOf(n.id)} accent={accent} onDone={refresh} />
        ))}
        {adding ? (
          <ExtraNote date={date} id={null} text="" media={[]} accent={accent} onDone={() => { setAdding(false); void refresh(); }} onCancel={() => setAdding(false)} />
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="hub-dashed-btn mt-3">＋ メモを追加</button>
        )}
      </section>

      {shifts.length > 0 && (
        <section className="hub-card p-4">
          <h2 className="hub-h2 mb-2">お仕事</h2>
          <ShiftList shifts={shifts} accent={accent} />
        </section>
      )}

      <button type="button" onClick={() => openTool("kiroku-calendar")}
        className="w-full hub-card p-3 flex items-center justify-center gap-1.5 text-sm font-bold text-[var(--accent)]">
        写真の追加・シフト・薬の登録はきろくカレンダーで <ExternalLink size={14} />
      </button>
    </div>
  );
}

function MediaGrid({ list }: { list: MediaInfo[] }) {
  if (list.length === 0) return null;
  return (
    <div className="grid grid-cols-3 gap-1.5 mt-3">
      {list.map((m) => (
        <figure key={m.id} className="m-0">
          {m.type === "video"
            ? <video src={m.url} className="w-full aspect-square object-cover rounded-lg" controls playsInline />
            : <img src={m.url} alt={m.caption} className="w-full aspect-square object-cover rounded-lg" />}
          {m.caption && <figcaption className="text-[11px] text-[var(--dim)] truncate mt-0.5">{m.caption}</figcaption>}
        </figure>
      ))}
    </div>
  );
}

/** 追加メモ1件（きろくカレンダーの「＋ メモを追加」で増える枠と同じもの） */
function ExtraNote({ date, id, text, media, accent, onDone, onCancel }: {
  date: string; id: string | null; text: string; media: MediaInfo[]; accent: string; onDone: () => void; onCancel?: () => void;
}) {
  const [value, setValue] = useState(text);
  const [editing, setEditing] = useState(id === null);
  useEffect(() => { setValue(text); }, [text]);
  const save = useMutation({ mutationFn: () => kiroku.saveExtraNote(date, id, value.trim()), onSuccess: () => { setEditing(false); onDone(); } });
  const del = useMutation({ mutationFn: () => kiroku.deleteExtraNote(date, id!), onSuccess: onDone });
  return (
    <div className="hub-subcard mt-3">
      {editing ? (
        <>
          <textarea aria-label="追加のメモ" className={`${inputCls} min-h-20`} value={value} onChange={(e) => setValue(e.target.value)} placeholder="メモ" autoFocus={id === null} />
          <div className="flex gap-2 mt-2">
            <button type="button" className="hub-primary-btn flex-1" style={{ background: accent }} disabled={save.isPending || !value.trim()} onClick={() => save.mutate()}>保存</button>
            <button type="button" className="hub-secondary-btn" onClick={() => { setValue(text); setEditing(false); onCancel?.(); }}>キャンセル</button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-[var(--text)] whitespace-pre-wrap break-words">{text}</p>
          <div className="flex gap-3 mt-1.5 text-xs">
            <button type="button" className="text-[var(--accent)] font-bold" onClick={() => setEditing(true)}>編集</button>
            <button type="button" className="text-[var(--danger)]" disabled={del.isPending}
              onClick={() => { if (confirm(media.length ? "このメモと、付けた写真・動画を削除しますか？" : "このメモを削除しますか？")) del.mutate(); }}>削除</button>
          </div>
        </>
      )}
      <MediaGrid list={media} />
    </div>
  );
}

export function ShiftList({ shifts, accent, onDelete }: { shifts: Shift[]; accent: string; onDelete?: (i: number) => void }) {
  return (
    <ul className="space-y-1.5">
      {shifts.map((s, i) => (
        <li key={i} className="flex items-center gap-2 text-sm">
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.color || accent }} />
          <span className="font-bold text-[var(--text-strong)]">{s.jobName}</span>
          <span className="text-[var(--dim)]">{s.payType === "monthly" ? "出勤" : `${s.start ?? ""}〜${s.end ?? ""}`}</span>
          {s.payType !== "monthly" && s.pay ? <span className="ml-auto tabular-nums">{yen(Math.round(s.pay))}</span> : <span className="ml-auto" />}
          {onDelete && (
            <button type="button" aria-label="この勤務を削除" className="text-[var(--dim)] px-1" onClick={() => onDelete(i)}>×</button>
          )}
        </li>
      ))}
    </ul>
  );
}
