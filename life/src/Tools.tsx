import { useEffect, useRef, useState } from "react";
import { TOOL_CHANGED } from "./meiboStore";
import { importOkozukai, isOkozukaiExport, mergeOkozukai, readOko } from "./walletStore";

// 以前から使っているツール。各フォルダの index.html をそのまま iframe で開くので、
// 保存データ（localStorage / IndexedDB）は今までと同じ場所のものが読まれる。
export type ToolDef = {
  id: string;
  name: string;
  desc: string;
  group: string;
  icon?: string;
  emoji: string;
};

export const TOOLS: ToolDef[] = [
  { id: "kiroku-calendar", name: "きろくカレンダー", desc: "服薬・メモ・シフトと給与", group: "記録・管理", icon: "kiroku-calendar/icons/icon-192.png", emoji: "📅" },
  { id: "meibo", name: "名簿", desc: "あだ名・タグ・色で人物を整理", group: "記録・管理", icon: "meibo/icons/icon-192.png", emoji: "👥" },
  { id: "sitememo", name: "サイトメモ", desc: "サイトとメモをタグで管理", group: "記録・管理", emoji: "🔖" },
  { id: "teiki-oshirase", name: "配布タイマー", desc: "配布の時刻をチャイムと通知で知らせる", group: "記録・管理", emoji: "⏰" },
  { id: "otoku-checker", name: "おとくチェック", desc: "単価を比べてどちらがお得か判定", group: "計算", icon: "otoku-checker/icons/icon-192.png", emoji: "🛒" },
  { id: "files", name: "ファイル変換", desc: "PDF結合・画像サイズ拡大・PNG変換", group: "ファイル", emoji: "🗂️" },
];
export const TOOL_ALIAS: Record<string, string> = { "pdf-merge": "files/pdf", "upscale-site": "files/upscale", png: "files/png" };
export const toolById = (id: string) => TOOLS.find((t) => t.id === id);

export function ToolIcon({ tool, size = 40 }: { tool: ToolDef; size?: number }) {
  const [broken, setBroken] = useState(false);
  return (
    <span
      className="shrink-0 grid place-items-center overflow-hidden bg-[var(--surface-soft)]"
      style={{ width: size, height: size, borderRadius: size * 0.24, fontSize: size * 0.55 }}
    >
      {tool.icon && !broken ? (
        <img src={tool.icon} alt="" className="w-full h-full object-cover" onError={() => setBroken(true)} />
      ) : (
        tool.emoji
      )}
    </span>
  );
}

/** 一度開いたツールの iframe を残しておき、切り替えても入力中の状態を保つ。 */
export function ToolFrames({
  current,
  sub,
  preload,
  ownBar,
  onOwnBar,
  onOpenMenu,
}: {
  current: string | null;
  sub: string;
  /** 開いていなくても裏で起動しておくツール（動作中の配布タイマーのチャイム・通知を止めないため） */
  preload: string[];
  ownBar: Record<string, boolean>;
  onOwnBar: (id: string) => void;
  onOpenMenu: () => void;
}) {
  const [opened, setOpened] = useState<string[]>(() => [...preload]);
  const frames = useRef<Record<string, HTMLIFrameElement | null>>({});
  const mobile = typeof window !== "undefined" ? window.matchMedia("(max-width: 767px)") : null;

  useEffect(() => {
    if (current && !opened.includes(current)) setOpened((o) => [...o, current]);
    else if (current && sub) {
      try { frames.current[current]!.contentWindow!.location.hash = sub; } catch { /* noop */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, sub]);

  // こちらの画面でツールのデータ（きろくカレンダー・名簿）を書き換えたら、次に開いたとき読み込み直す
  const stale = useRef<Set<string>>(new Set());
  useEffect(() => {
    const mark = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (opened.includes(id)) stale.current.add(id);
    };
    window.addEventListener(TOOL_CHANGED, mark);
    return () => window.removeEventListener(TOOL_CHANGED, mark);
  }, [opened]);
  useEffect(() => {
    if (current && stale.current.has(current)) {
      stale.current.delete(current);
      try { frames.current[current]?.contentWindow?.location.reload(); } catch { /* noop */ }
    }
  }, [current]);

  useEffect(() => {
    const tell = (f: HTMLIFrameElement | null) => {
      try { f?.contentWindow?.postMessage({ type: "hub:mode", mobile: true }, location.origin); } catch { /* noop */ }
    };
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== location.origin || !e.data) return;
      const from = Object.keys(frames.current).find((k) => frames.current[k]?.contentWindow === e.source);
      if (e.data.type === "hub:own-bar" && from) { onOwnBar(from); tell(frames.current[from] ?? null); }
      if (e.data.type === "hub:open-menu") onOpenMenu();
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [onOwnBar, onOpenMenu, mobile]);

  return (
    <>
      {opened.map((id) => (
        <iframe
          key={id}
          ref={(el) => { frames.current[id] = el; }}
          src={`${id}/${id === current && sub ? "#" + sub : ""}`}
          aria-hidden={id !== current}
          title={toolById(id)?.name ?? id}
          allow="clipboard-read; clipboard-write; fullscreen"
          hidden={id !== current}
          onLoad={(e) => {
            try { e.currentTarget.contentWindow?.postMessage({ type: "hub:mode", mobile: true }, location.origin); } catch { /* noop */ }
          }}
          className="fixed inset-x-0 top-0 w-full border-0 bg-[var(--bg)] z-40"
          style={{ height: ownBar[id] ? "100%" : "calc(100% - 57px - env(safe-area-inset-bottom))" }}
        />
      ))}
    </>
  );
}

// ---------- ツール一覧・バックアップ・ホーム画面アイコン ----------

type Backup = { exportAll: () => Promise<unknown>; importAll: (d: unknown) => Promise<void> };
declare global { interface Window { ToolsBackup?: Backup } }

const ICONS = [
  { id: "okame", label: "オカメ", src: "life/icon-180.png", big: "life/icon-512.png" },
  { id: "grid-blue", label: "青" }, { id: "grid-black", label: "黒" }, { id: "grid-white", label: "白" },
  { id: "grid-green", label: "緑" }, { id: "dots-orange", label: "オレンジ" }, { id: "stack-indigo", label: "紫" },
  { id: "kiroku", label: "きろくカレンダー", src: "kiroku-calendar/icons/apple-touch-icon.png", big: "kiroku-calendar/icons/icon-512.png" },
  { id: "okozukai", label: "財布" },
  { id: "meibo", label: "名簿", src: "meibo/icons/apple-touch-icon.png", big: "meibo/icons/icon-512.png" },
  { id: "otoku", label: "おとくチェック", src: "otoku-checker/icons/icon-180.png", big: "otoku-checker/icons/icon-512.png" },
];
const iconSrc = (ic: (typeof ICONS)[number], big = false) =>
  ic.src ? (big ? ic.big! : ic.src) : `icons/${ic.id}${big ? "-512" : "-180"}.png`;

let manifestUrl: string | null = null;
export function applyHomeIcon(id: string) {
  const ic = ICONS.find((x) => x.id === id) ?? ICONS[0]!;
  const touch = document.getElementById("touch-icon") as HTMLLinkElement | null;
  const fav = document.getElementById("fav-icon") as HTMLLinkElement | null;
  if (touch) touch.href = iconSrc(ic);
  if (fav) fav.href = iconSrc(ic);
  const base = location.href.replace(/[#?].*$/, "").replace(/[^/]*$/, "");
  const manifest = {
    name: "マイライフホーム", short_name: "ライフ", start_url: base, scope: base, display: "standalone",
    background_color: "#dde5ee", theme_color: "#dde5ee",
    icons: [
      { src: base + iconSrc(ic), sizes: "180x180", type: "image/png" },
      { src: base + iconSrc(ic, true), sizes: "512x512", type: "image/png" },
    ],
  };
  if (manifestUrl) URL.revokeObjectURL(manifestUrl);
  manifestUrl = URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: "application/manifest+json" }));
  const link = document.getElementById("manifest-link") as HTMLLinkElement | null;
  if (link) link.href = manifestUrl;
}
export const ICON_KEY = "tools-hub:icon";
export const DEFAULT_ICON = "okame";

export function ToolsView({ openTool, accent }: { openTool: (id: string) => void; accent: string }) {
  const groups: { name: string; items: ToolDef[] }[] = [];
  TOOLS.forEach((t) => {
    let g = groups.find((x) => x.name === t.group);
    if (!g) groups.push((g = { name: t.group, items: [] }));
    g.items.push(t);
  });
  const [icon, setIcon] = useState(() => {
    try { return localStorage.getItem(ICON_KEY) || DEFAULT_ICON; } catch { return DEFAULT_ICON; }
  });
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const pickIcon = (id: string) => {
    setIcon(id);
    try { localStorage.setItem(ICON_KEY, id); } catch { /* noop */ }
    applyHomeIcon(id);
  };

  const doExport = async () => {
    if (!window.ToolsBackup) return;
    setBusy(true);
    setStatus("書き出しています…");
    try {
      const data = await window.ToolsBackup.exportAll();
      const blob = new Blob([JSON.stringify(data)], { type: "application/json" });
      const d = new Date();
      const name = `tools-backup-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}.json`;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 10000);
      setStatus(`${name}（${(blob.size / 1024 / 1024).toFixed(1)}MB）を保存しました。`);
    } catch (e) {
      setStatus("書き出せませんでした：" + (e instanceof Error ? e.message : String(e)));
    }
    setBusy(false);
  };
  const doImport = async (f: File) => {
    if (!window.ToolsBackup) return;
    let data: unknown;
    try { data = JSON.parse(await f.text()); } catch { setStatus("復元できませんでした：JSON のファイルではありません"); return; }
    // 以前のお小遣い帳の書き出しファイルなら、全部を置き換えずに家計簿の記録へ足す
    if (isOkozukaiExport(data)) {
      try {
        const { added } = mergeOkozukai(readOko(), data);
        if (added.wallets + added.tx + added.categories === 0) { setStatus("このお小遣い帳のファイルの記録は、すべて家計簿に入っています。"); return; }
        if (!confirm(`お小遣い帳のファイルです。財布 ${added.wallets}件・記録 ${added.tx}件を家計簿に追加します。今のデータはそのまま残ります。よろしいですか？`)) return;
        const r = importOkozukai(data);
        setStatus(`家計簿に財布 ${r.wallets}件・記録 ${r.tx}件を追加しました。`);
      } catch (e) {
        setStatus("読み込めませんでした：" + (e instanceof Error ? e.message : String(e)));
      }
      return;
    }
    if (!confirm(`「${f.name}」の内容で、全データを置き換えます。今のデータは消えます。よろしいですか？`)) return;
    setBusy(true);
    setStatus("復元しています…");
    try {
      // 開いているツールがデータベースをつかんだままだと消せないので、ページごと閉じる
      document.querySelectorAll("iframe").forEach((el) => el.remove());
      await window.ToolsBackup.importAll(data);
      setStatus("復元しました。読み込み直します…");
      setTimeout(() => location.reload(), 800);
    } catch (e) {
      setStatus("復元できませんでした：" + (e instanceof Error ? e.message : String(e)));
      setBusy(false);
    }
  };

  return (
    <div className="py-3 space-y-4">
      {groups.map((g) => (
        <section key={g.name}>
          <h2 className="text-xs font-bold text-[var(--dim)] px-1 mb-2">{g.name}</h2>
          <div className="hub-card divide-y divide-[var(--border)] overflow-hidden">
            {g.items.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => openTool(t.id)}
                className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-[var(--surface-soft)]"
              >
                <ToolIcon tool={t} />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-[var(--text-strong)]">{t.name}</span>
                  <span className="block text-xs text-[var(--dim)] truncate">{t.desc}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}

      <section>
        <h2 className="text-xs font-bold text-[var(--dim)] px-1 mb-2">バックアップ</h2>
        <div className="hub-card p-4">
          <p className="text-xs text-[var(--dim)] mb-3">全ツールとホーム・SNS・日記・家計簿の記録、写真を1ファイルにまとめます。</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={doExport}
              className="rounded-full py-2.5 text-sm font-bold text-white disabled:opacity-50" style={{ background: accent }}>
              書き出す
            </button>
            <button type="button" disabled={busy} onClick={() => { if (fileRef.current) { fileRef.current.value = ""; fileRef.current.click(); } }}
              className="rounded-full py-2.5 text-sm font-bold border border-[var(--border)] text-[var(--text-strong)] disabled:opacity-50">
              復元する
            </button>
          </div>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void doImport(f); }} />
          {status && <p role="status" className="text-xs text-[var(--dim)] mt-3">{status}</p>}
        </div>
      </section>

      <section>
        <h2 className="text-xs font-bold text-[var(--dim)] px-1 mb-2">ホーム画面のアイコン</h2>
        <div className="hub-card p-4">
          <div className="grid grid-cols-6 gap-2.5">
            {ICONS.map((ic) => (
              <button key={ic.id} type="button" aria-label={ic.label} aria-pressed={icon === ic.id}
                onClick={() => pickIcon(ic.id)}
                className="aspect-square rounded-[22%] overflow-hidden"
                style={{ outline: icon === ic.id ? `3px solid ${accent}` : "none", outlineOffset: 2 }}>
                <img src={iconSrc(ic)} alt="" className="w-full h-full block" />
              </button>
            ))}
          </div>
          <p className="text-xs text-[var(--dim)] mt-3">選んでから「ホーム画面に追加」すると、このアイコンになります。</p>
        </div>
      </section>
    </div>
  );
}
