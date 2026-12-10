import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Cake, ExternalLink, Search, UserPlus } from "lucide-react";
import {
  MEIBO_COLORS, addPerson, daysUntilBirthday, loadMeibo, searchPeople, updatePersonNote,
  type MeiboState, type Person,
} from "./meiboStore";
import { ErrorNote, PrimaryButton, Sheet, inputCls, labelCls } from "./lib";

const initial = (p: Person) => (p.name.trim()[0] ?? "?");

function Dot({ p, size = 30 }: { p: Person; size?: number }) {
  return (
    <span className="rounded-full shrink-0 grid place-items-center text-white font-bold"
      style={{ width: size, height: size, fontSize: size * 0.45, background: MEIBO_COLORS[p.color] ?? "#a8b3c0" }}>
      {initial(p)}
    </span>
  );
}

/** ホームの「名簿」欄：もうすぐ誕生日の人、人物検索、その場での追加 */
export function PeopleSection({ accent, openTool }: { accent: string; openTool: (id: string) => void }) {
  const q = useQuery({ queryKey: ["meibo"], queryFn: loadMeibo });
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Person | null>(null);
  const [adding, setAdding] = useState(false);
  const s = q.data;
  if (!s) return null;
  const soon = s.people
    .map((p) => ({ p, d: daysUntilBirthday(p.birthday) }))
    .filter((x): x is { p: Person; d: number } => x.d !== null && x.d <= 7)
    .sort((a, b) => a.d - b.d);
  const hits = searchPeople(s, query).slice(0, 20);

  return (
    <section>
      <div className="flex items-center justify-between mb-2 px-1">
        <h2 className="font-dot text-base" style={{ color: accent }}>名簿</h2>
        <button type="button" onClick={() => openTool("meibo")} className="inline-flex items-center gap-1 text-xs font-bold text-[var(--dim)]">
          {s.people.length}人 <ExternalLink size={12} />
        </button>
      </div>
      <div className="hub-card p-4 space-y-3">
        {soon.length > 0 && (
          <ul className="space-y-2">
            {soon.map(({ p, d }) => (
              <li key={p.id}>
                <button type="button" onClick={() => setOpen(p)} className="w-full flex items-center gap-2.5 text-left">
                  <Dot p={p} />
                  <span className="flex-1 min-w-0 text-sm font-bold text-[var(--text-strong)] truncate">{p.name}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold shrink-0" style={{ color: d === 0 ? "#d9534f" : accent }}>
                    <Cake size={14} /> {d === 0 ? "今日が誕生日" : `あと${d}日`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
            <input aria-label="名簿を検索" className={`${inputCls} pl-8`} value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="名前・あだ名・特徴で探す" />
          </div>
          <button type="button" aria-label="名簿に追加" onClick={() => setAdding(true)}
            className="w-10 h-10 rounded-full grid place-items-center text-white shrink-0" style={{ background: accent }}>
            <UserPlus size={17} />
          </button>
        </div>
        {query.trim() && (
          hits.length === 0
            ? <p className="text-sm text-[var(--dim)]">見つかりませんでした。</p>
            : (
              <ul className="divide-y divide-[var(--border)]">
                {hits.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => setOpen(p)} className="w-full flex items-center gap-2.5 py-2 text-left">
                      <Dot p={p} />
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-[var(--text-strong)] truncate">
                          {p.name}{p.aliases.length > 0 && <span className="font-normal text-[var(--dim)]">（{p.aliases.join("・")}）</span>}
                        </span>
                        {p.note && <span className="block text-xs text-[var(--dim)] truncate">{p.note}</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )
        )}
      </div>
      {open && <PersonSheet s={s} person={open} accent={accent} onClose={() => setOpen(null)} openTool={openTool} />}
      {adding && <AddPersonSheet accent={accent} onClose={() => setAdding(false)} />}
    </section>
  );
}

function PersonSheet({ s, person, accent, onClose, openTool }: { s: MeiboState; person: Person; accent: string; onClose: () => void; openTool: (id: string) => void }) {
  const qc = useQueryClient();
  const [note, setNote] = useState(person.note);
  useEffect(() => setNote(person.note), [person]);
  const save = useMutation({
    mutationFn: () => updatePersonNote(person.id, note),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["meibo"] }); onClose(); },
  });
  const names = (ids: string[], list: { id: string; name: string }[]) => ids.map((id) => list.find((x) => x.id === id)?.name).filter(Boolean) as string[];
  const places = names(person.placeIds, s.places);
  const tags = names(person.tagIds, s.tags);
  const b = person.birthday;
  return (
    <Sheet title={person.name} onClose={onClose}>
      <div className="flex items-center gap-3 mb-2">
        <Dot p={person} size={44} />
        <div className="min-w-0">
          {person.kana && <p className="text-xs text-[var(--dim)]">{person.kana}</p>}
          {person.aliases.length > 0 && <p className="text-sm text-[var(--text-strong)]">あだ名：{person.aliases.join("・")}</p>}
          {b && <p className="text-sm text-[var(--text-strong)]">誕生日：{b.year ? `${b.year}年` : ""}{b.month}月{b.day}日</p>}
        </div>
      </div>
      {(places.length > 0 || tags.length > 0) && (
        <div className="flex flex-wrap gap-1.5 mb-1">
          {places.map((n) => <span key={"p" + n} className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white" style={{ background: accent }}>{n}</span>)}
          {tags.map((n) => <span key={"t" + n} className="rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-[var(--pill)] text-[var(--dim)]">{n}</span>)}
        </div>
      )}
      <label className={labelCls} htmlFor="person-note">特徴メモ</label>
      <textarea id="person-note" className={`${inputCls} min-h-24`} value={note} onChange={(e) => setNote(e.target.value)} />
      <ErrorNote message={save.error ? "保存できませんでした" : null} />
      <PrimaryButton color={accent} disabled={save.isPending || note === person.note} onClick={() => save.mutate()}>メモを保存</PrimaryButton>
      <button type="button" onClick={() => { onClose(); openTool("meibo"); }}
        className="w-full mt-2 py-2 text-sm font-bold text-[var(--dim)] inline-flex items-center justify-center gap-1">
        場所・タグ・色の編集は名簿で <ExternalLink size={13} />
      </button>
    </Sheet>
  );
}

function AddPersonSheet({ accent, onClose }: { accent: string; onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [kana, setKana] = useState("");
  const [aliases, setAliases] = useState("");
  const [bday, setBday] = useState(""); // M/D または YYYY/M/D
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => {
      let birthday: Person["birthday"] = null;
      if (bday.trim()) {
        const m = bday.normalize("NFKC").trim().match(/^(?:(\d{4})[/.-])?(\d{1,2})[/.-](\d{1,2})$/);
        if (!m || +m[2]! < 1 || +m[2]! > 12 || +m[3]! < 1 || +m[3]! > 31) throw new Error("誕生日は 5/3 や 1990/5/3 の形で入れてください");
        birthday = { year: m[1] ? +m[1] : null, month: +m[2]!, day: +m[3]! };
      }
      return addPerson({ name: name.trim(), kana: kana.trim(), aliases: aliases.split(/[、,，\s　]+/).map((x) => x.trim()).filter(Boolean), note: note.trim(), birthday });
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["meibo"] }); onClose(); },
    onError: (e) => setError(e instanceof Error ? e.message : "保存できませんでした"),
  });
  return (
    <Sheet title="名簿に追加" onClose={onClose}>
      <label className={labelCls} htmlFor="np-name">名前</label>
      <input id="np-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
      <label className={labelCls} htmlFor="np-kana">ふりがな</label>
      <input id="np-kana" className={inputCls} value={kana} onChange={(e) => setKana(e.target.value)} />
      <label className={labelCls} htmlFor="np-alias">あだ名（読点で区切って複数）</label>
      <input id="np-alias" className={inputCls} value={aliases} onChange={(e) => setAliases(e.target.value)} />
      <label className={labelCls} htmlFor="np-bday">誕生日</label>
      <input id="np-bday" className={inputCls} value={bday} onChange={(e) => setBday(e.target.value)} placeholder="例：5/3（年は省略できます）" />
      <label className={labelCls} htmlFor="np-note">特徴メモ</label>
      <textarea id="np-note" className={`${inputCls} min-h-20`} value={note} onChange={(e) => setNote(e.target.value)} />
      <ErrorNote message={error} />
      <PrimaryButton color={accent} disabled={save.isPending} onClick={() => { if (!name.trim()) { setError("名前を入力してください"); return; } save.mutate(); }}>
        追加する
      </PrimaryButton>
    </Sheet>
  );
}
