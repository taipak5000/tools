import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ExternalLink, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { ErrorNote, PrimaryButton, Sheet, inputCls, labelCls } from "./lib";
import { TOOL_CHANGED, norm } from "./meiboStore";

// サイトメモ（sitememo/）と同じ localStorage を直接読み書きする
const KEY = "site-memo-data-v1";
type Memo = { id: string; title: string; content: string };
type Site = { id: string; name: string; url: string; tags: string[]; memos: Memo[]; pinned: boolean; createdAt: number; deletedAt: number | null };
type Data = { sites: Site[]; trash: Site[] };

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`);
const fix = (s: Partial<Site>): Site => ({
  id: s.id || uid(), name: s.name || "", url: s.url || "", tags: Array.isArray(s.tags) ? s.tags : [],
  memos: Array.isArray(s.memos) ? s.memos : [], pinned: !!s.pinned, createdAt: s.createdAt || Date.now(), deletedAt: s.deletedAt || null,
});
function load(): Data {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null");
    if (Array.isArray(raw)) return { sites: raw.map(fix), trash: [] };
    if (raw && typeof raw === "object") return { sites: (raw.sites ?? []).map(fix), trash: (raw.trash ?? []).map(fix) };
  } catch { /* 壊れたデータは空扱い */ }
  return { sites: [], trash: [] };
}
function save(d: Data) {
  localStorage.setItem(KEY, JSON.stringify(d));
  window.dispatchEvent(new CustomEvent(TOOL_CHANGED, { detail: "sitememo" }));
}
const normalizeUrl = (u: string) => { const t = u.trim(); return !t ? "" : /^https?:\/\//i.test(t) ? t : `https://${t}`; };
const host = (u: string) => { try { return new URL(normalizeUrl(u)).hostname; } catch { return u; } };

export function SiteMemoSection({ query, accent, openTool }: { query: string; accent: string; openTool: (id: string) => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["sitememo"], queryFn: async () => load() });
  const [tag, setTag] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<Site | "new" | null>(null);
  // サイトメモ側の変更（別画面で保存されたとき）も拾う
  useEffect(() => {
    const on = (e: StorageEvent) => { if (e.key === KEY) void qc.invalidateQueries({ queryKey: ["sitememo"] }); };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, [qc]);
  const mut = useMutation({
    mutationFn: async (fn: (d: Data) => void) => { const d = load(); fn(d); save(d); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sitememo"] }),
  });

  const sites = q.data?.sites ?? [];
  const tags = useMemo(() => [...new Set(sites.flatMap((s) => s.tags))].sort((a, b) => a.localeCompare(b, "ja")), [sites]);
  const tokens = query.normalize("NFKC").split(/[\s　]+/).map(norm).filter(Boolean);
  const shown = sites
    .filter((s) => !tag || s.tags.includes(tag))
    .filter((s) => {
      if (!tokens.length) return true;
      const hay = norm([s.name, s.url, ...s.tags, ...s.memos.flatMap((m) => [m.title, m.content])].join(" "));
      return tokens.every((t) => hay.includes(t));
    })
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.name.localeCompare(b.name, "ja"));

  return (
    <section className="mt-6">
      <div className="flex items-center justify-between mb-3 px-1">
        <button type="button" onClick={() => openTool("sitememo")} className="text-sm font-bold text-[var(--text-strong)] inline-flex items-center gap-1">
          サイトメモ {sites.length}件 <ExternalLink size={13} className="text-[var(--dim)]" />
        </button>
        <button type="button" onClick={() => setEditing("new")}
          className="inline-flex items-center gap-1 rounded-full text-white text-xs font-bold px-3.5 py-2" style={{ background: accent }}>
          <Plus size={14} /> サイトを追加
        </button>
      </div>
      {tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          <span className="text-[11px] font-bold text-[var(--dim)] mr-1">タグ</span>
          {tags.map((t) => (
            <button key={t} type="button" onClick={() => setTag(tag === t ? "" : t)} aria-pressed={tag === t}
              className="rounded-full px-3 py-1 text-xs font-bold"
              style={tag === t ? { background: accent, color: "#fff" } : { background: "var(--pill)", color: "var(--dim)" }}>
              {t}
            </button>
          ))}
        </div>
      )}
      {shown.length === 0 ? (
        <p className="text-sm text-[var(--dim)] px-1">{sites.length ? "見つかりませんでした。" : "サイトメモはまだありません。"}</p>
      ) : (
        <div className="space-y-2.5">
          {shown.map((s) => (
            <article key={s.id} className="hub-card p-3.5">
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[var(--text-strong)] truncate">{s.name || host(s.url)}</p>
                  {s.url && (
                    <a href={normalizeUrl(s.url)} target="_blank" rel="noopener noreferrer" className="text-xs truncate block" style={{ color: accent }}>
                      {host(s.url)}
                    </a>
                  )}
                  {s.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {s.tags.map((t) => <span key={t} className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-[var(--pill)] text-[var(--dim)]">{t}</span>)}
                    </div>
                  )}
                </div>
                <button type="button" aria-label={s.pinned ? "ピンを外す" : "ピン留め"} aria-pressed={s.pinned}
                  onClick={() => mut.mutate((d) => { const x = d.sites.find((y) => y.id === s.id); if (x) x.pinned = !x.pinned; })}
                  className="w-8 h-8 grid place-items-center rounded-full shrink-0" style={{ color: s.pinned ? "#f5a623" : "var(--dim)" }}>
                  <Star size={16} fill={s.pinned ? "currentColor" : "none"} />
                </button>
                <button type="button" aria-label="サイトを編集" onClick={() => setEditing(s)} className="w-8 h-8 grid place-items-center rounded-full text-[var(--dim)] shrink-0">
                  <Pencil size={15} />
                </button>
                <button type="button" aria-label="サイトを削除"
                  onClick={() => { if (confirm(`「${s.name || host(s.url)}」をゴミ箱に移します（30日間はサイトメモで元に戻せます）`)) mut.mutate((d) => {
                    const i = d.sites.findIndex((y) => y.id === s.id);
                    if (i >= 0) { const [x] = d.sites.splice(i, 1); x!.deletedAt = Date.now(); d.trash.unshift(x!); }
                  }); }}
                  className="w-8 h-8 grid place-items-center rounded-full text-[var(--dim)] shrink-0">
                  <Trash2 size={15} />
                </button>
              </div>
              {s.memos.length > 0 && (
                <>
                  <button type="button" onClick={() => setOpen(open === s.id ? null : s.id)}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[var(--dim)]" aria-expanded={open === s.id}>
                    メモ {s.memos.length}件 <ChevronDown size={13} className={open === s.id ? "rotate-180" : ""} />
                  </button>
                  {open === s.id && s.memos.map((m) => (
                    <div key={m.id} className="mt-2 rounded-xl bg-[var(--surface-soft)] p-2.5">
                      {m.title && <p className="text-xs font-bold text-[var(--text-strong)]">{m.title}</p>}
                      <p className="text-xs text-[var(--text)] whitespace-pre-wrap break-words">{m.content}</p>
                    </div>
                  ))}
                </>
              )}
            </article>
          ))}
        </div>
      )}
      {editing && (
        <SiteForm accent={accent} initial={editing === "new" ? null : editing} onClose={() => setEditing(null)}
          onSave={(v) => mut.mutateAsync((d) => {
            if (editing === "new") d.sites.push(fix({ ...v, id: uid(), createdAt: Date.now() }));
            else { const x = d.sites.find((y) => y.id === editing.id); if (x) Object.assign(x, v); }
          })} />
      )}
    </section>
  );
}

function SiteForm({ accent, initial, onClose, onSave }: {
  accent: string; initial: Site | null; onClose: () => void;
  onSave: (v: Pick<Site, "name" | "url" | "tags" | "memos">) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [tags, setTags] = useState((initial?.tags ?? []).join("、"));
  const [memos, setMemos] = useState<Memo[]>(initial?.memos ?? []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!name.trim() && !url.trim()) { setError("サイト名かURLを入力してください"); return; }
    setBusy(true);
    try {
      await onSave({
        name: name.trim(), url: url.trim(),
        tags: [...new Set(tags.split(/[、,，\s　]+/).map((t) => t.trim()).filter(Boolean))],
        memos: memos.filter((m) => m.title.trim() || m.content.trim()),
      });
      onClose();
    } catch { setError("保存できませんでした"); setBusy(false); }
  };
  return (
    <Sheet title={initial ? "サイトを編集" : "サイトを追加"} onClose={onClose}>
      <label className={labelCls} htmlFor="sm-name">サイト名</label>
      <input id="sm-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
      <label className={labelCls} htmlFor="sm-url">URL</label>
      <input id="sm-url" className={inputCls} value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" placeholder="https://" />
      <label className={labelCls} htmlFor="sm-tags">タグ（読点で区切って複数）</label>
      <input id="sm-tags" className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} />
      <label className={labelCls}>メモ</label>
      <div className="space-y-2">
        {memos.map((m, i) => (
          <div key={m.id} className="rounded-xl border border-[var(--border)] p-2 space-y-1.5">
            <input aria-label={`メモ${i + 1}の見出し`} className={inputCls} placeholder="見出し（任意）" value={m.title}
              onChange={(e) => setMemos(memos.map((x) => (x.id === m.id ? { ...x, title: e.target.value } : x)))} />
            <textarea aria-label={`メモ${i + 1}の本文`} className={`${inputCls} min-h-16`} value={m.content}
              onChange={(e) => setMemos(memos.map((x) => (x.id === m.id ? { ...x, content: e.target.value } : x)))} />
            <button type="button" onClick={() => setMemos(memos.filter((x) => x.id !== m.id))} className="text-xs font-bold text-[var(--dim)]">このメモを消す</button>
          </div>
        ))}
        <button type="button" onClick={() => setMemos([...memos, { id: uid(), title: "", content: "" }])}
          className="w-full rounded-xl border border-dashed border-[var(--border)] py-2 text-xs font-bold text-[var(--dim)]">
          ＋ メモを追加
        </button>
      </div>
      <ErrorNote message={error} />
      <PrimaryButton color={accent} disabled={busy} onClick={() => void submit()}>保存する</PrimaryButton>
    </Sheet>
  );
}
