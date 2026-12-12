// 家計簿の財布・振替・グラフ・集計が使うデータ。
// 以前のお小遣い帳と同じ localStorage の "okozukai.v1" をそのまま読み書きするので、
// これまでの財布と記録はそのまま引き継がれ、バックアップにも今まで通り入る。
import { useSyncExternalStore } from "react";

export const OKO_KEY = "okozukai.v1";
export const OKO_CHANGED = "oko-changed";
/** 家計簿で財布を選ばずに記録した支出の入れ先（合計外） */
export const NO_WALLET_ID = "life-no-wallet";

export type Wallet = { id: string; name: string; color: string; inTotal: boolean; createdAt: string };
export type TxKind = "in" | "out" | "transfer" | "adjust";
export type Tx = { id: string; walletId: string; amount: number; kind: TxKind; memo?: string; at: string; categoryId?: string; transferId?: string };
export type Category = { id: string; name: string; color: string };
export type OkoData = { wallets: Wallet[]; tx: Tx[]; categories: Category[]; settings: Record<string, unknown> };

export const PALETTE = ["#ff3b30", "#ff9500", "#ffcc00", "#34c759", "#00c7be", "#30b0c7", "#007aff", "#5856d6", "#af52de", "#ff2d55", "#a2845e", "#8e8e93", "#1c1c1e", "#6b8e23"];
const DEFAULT_CATS = ["食費", "おやつ・ジュース", "ゲーム", "本・マンガ", "交通費", "服・小物", "お小遣い", "プレゼント", "その他"];
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function readOko(): OkoData { return read(); }
function read(): OkoData {
  let data: Partial<OkoData> = {};
  try { data = JSON.parse(localStorage.getItem(OKO_KEY) || "{}") as Partial<OkoData>; } catch { /* 壊れたデータは空扱い */ }
  return {
    wallets: Array.isArray(data.wallets) ? data.wallets : [],
    tx: Array.isArray(data.tx) ? data.tx : [],
    categories: Array.isArray(data.categories) ? data.categories
      : DEFAULT_CATS.map((name, i) => ({ id: uid(), name, color: PALETTE[(i * 3) % PALETTE.length]! })),
    settings: data.settings ?? {},
  };
}

let cache: OkoData | null = null;
const listeners = new Set<() => void>();
/** 保存したことを、家計簿の画面と（開いていれば）以前のお小遣い帳に知らせる */
export function notifyOko() {
  cache = null;
  listeners.forEach((l) => l());
  window.dispatchEvent(new Event(OKO_CHANGED));
}
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => { if (e.key === OKO_KEY) notifyOko(); });
}
function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }
function snapshot(): OkoData { return (cache ??= read()); }
export function useOko(): OkoData { return useSyncExternalStore(subscribe, snapshot, snapshot); }

/** 今の中身を取り出して書き換え、保存する */
export function change(fn: (d: OkoData) => void) {
  const d = read();
  fn(d);
  localStorage.setItem(OKO_KEY, JSON.stringify({ version: 2, wallets: d.wallets, tx: d.tx, categories: d.categories, settings: d.settings, savedAt: new Date().toISOString() }));
  notifyOko();
}

// ---------- 計算 ----------
const pad2 = (n: number) => String(n).padStart(2, "0");
export const monthEnd = (y: number, m: number) => new Date(y, m + 1, 0, 23, 59, 59, 999);
export const dayKey = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
export const toLocalInput = (iso: string | Date) => { const d = new Date(iso); return `${dayKey(d.toISOString())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
export const fromLocalInput = (v: string) => (v ? new Date(v) : new Date()).toISOString();
export const isFlow = (t: Tx) => t.kind !== "transfer" && t.kind !== "adjust";

export function balance(d: OkoData, walletId: string, until?: Date) {
  let s = 0;
  for (const t of d.tx) if (t.walletId === walletId && (!until || new Date(t.at) <= until)) s += t.amount;
  return s;
}
export function totalBalance(d: OkoData, until?: Date) {
  return d.wallets.reduce((s, w) => (w.inTotal ? s + balance(d, w.id, until) : s), 0);
}
export function monthStats(d: OkoData, walletIds: string[], y: number, m: number) {
  const from = new Date(y, m, 1), to = monthEnd(y, m);
  let inc = 0, exp = 0;
  for (const t of d.tx) {
    if (!walletIds.includes(t.walletId) || !isFlow(t)) continue;
    const at = new Date(t.at);
    if (at < from || at > to) continue;
    if (t.amount > 0) inc += t.amount; else exp -= t.amount;
  }
  return { inc, exp };
}

// ---------- 書き換え ----------
export function addWallet(w: { name: string; color: string; inTotal: boolean; initial: number }) {
  change((d) => {
    const nw: Wallet = { id: uid(), name: w.name, color: w.color, inTotal: w.inTotal, createdAt: new Date().toISOString() };
    d.wallets.push(nw);
    if (w.initial) d.tx.push({ id: uid(), walletId: nw.id, amount: w.initial, kind: "adjust", memo: "初期残高", at: new Date().toISOString() });
  });
}
export function updateWallet(id: string, patch: Partial<Pick<Wallet, "name" | "color" | "inTotal">>) {
  change((d) => { const w = d.wallets.find((x) => x.id === id); if (w) Object.assign(w, patch); });
}
/** 財布と、その財布の記録を消す。振替は相手側の記録も消す */
export function removeWallet(id: string) {
  change((d) => {
    const tids = new Set(d.tx.filter((t) => t.walletId === id && t.transferId).map((t) => t.transferId));
    d.tx = d.tx.filter((t) => t.walletId !== id && !(t.transferId && tids.has(t.transferId)));
    d.wallets = d.wallets.filter((w) => w.id !== id);
  });
}
export function moveWallet(id: string, dir: -1 | 1) {
  change((d) => {
    const i = d.wallets.findIndex((w) => w.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= d.wallets.length) return;
    [d.wallets[i], d.wallets[j]] = [d.wallets[j]!, d.wallets[i]!];
  });
}
export function addTx(t: Omit<Tx, "id">) { change((d) => { d.tx.push({ ...t, id: uid() }); }); }
/** 記録を書き換える。振替なら相手側の金額・メモ・日時もそろえる */
export function updateTx(id: string, patch: { amount: number; memo: string; at: string; kind?: TxKind; categoryId?: string }) {
  change((d) => {
    const t = d.tx.find((x) => x.id === id);
    if (!t) return;
    if (t.transferId) {
      for (const x of d.tx.filter((y) => y.transferId === t.transferId)) Object.assign(x, { amount: Math.sign(x.amount) * Math.abs(patch.amount), memo: patch.memo, at: patch.at });
      return;
    }
    Object.assign(t, { amount: patch.amount, memo: patch.memo, at: patch.at });
    if (patch.kind) t.kind = patch.kind;
    if (patch.categoryId) t.categoryId = patch.categoryId; else delete t.categoryId;
  });
}
export function removeTx(id: string) {
  change((d) => {
    const t = d.tx.find((x) => x.id === id);
    if (!t) return;
    d.tx = d.tx.filter((x) => x.id !== id && !(t.transferId && x.transferId === t.transferId));
  });
}
export function transfer(fromId: string, toId: string, amount: number, memo: string, at: string) {
  change((d) => {
    const transferId = uid();
    d.tx.push({ id: uid(), walletId: fromId, amount: -amount, kind: "transfer", memo, at, transferId });
    d.tx.push({ id: uid(), walletId: toId, amount, kind: "transfer", memo, at, transferId });
    d.settings.lastTransfer = { from: fromId, to: toId };
  });
}
export function saveCategory(c: { id?: string; name: string; color: string }) {
  change((d) => {
    const hit = c.id && d.categories.find((x) => x.id === c.id);
    if (hit) Object.assign(hit, { name: c.name, color: c.color });
    else d.categories.push({ id: uid(), name: c.name, color: c.color });
  });
}
/** カテゴリを消しても記録は消さない（その記録は未分類になる） */
export function removeCategory(id: string) {
  change((d) => {
    d.categories = d.categories.filter((c) => c.id !== id);
    for (const t of d.tx) if (t.categoryId === id) delete t.categoryId;
  });
}
export function moveCategory(id: string, dir: -1 | 1) {
  change((d) => {
    const i = d.categories.findIndex((c) => c.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= d.categories.length) return;
    [d.categories[i], d.categories[j]] = [d.categories[j]!, d.categories[i]!];
  });
}
export function saveSetting(key: string, value: unknown) { change((d) => { d.settings[key] = value; }); }

// ---------- 以前のお小遣い帳の書き出しファイルを取り込む ----------
// お小遣い帳の「バックアップを書き出す」で保存した JSON（{ version, wallets, tx, categories, settings }）を、
// 今の記録に「足す」。今の財布・記録・カテゴリ・設定は書き換えも削除もしない。
// 同じ id の財布や記録はすでに入っているものとして飛ばすので、同じファイルを何度読み込んでも二重にならない。
export type OkoImportResult = { wallets: number; tx: number; categories: number; skipped: number };

const TX_KINDS: TxKind[] = ["in", "out", "transfer", "adjust"];
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** ファイルの中身が以前のお小遣い帳の書き出し形式かどうか */
export function isOkozukaiExport(raw: unknown): boolean {
  if (!raw || typeof raw !== "object") return false;
  const o = raw as Record<string, unknown>;
  return Array.isArray(o.wallets) && Array.isArray(o.tx) && !("format" in o);
}

/** 今のデータ cur に、ファイルの中身 raw を足した結果を返す（cur 自体は変えない） */
export function mergeOkozukai(cur: OkoData, raw: unknown): { next: OkoData; added: OkoImportResult } {
  if (!isOkozukaiExport(raw)) throw new Error("お小遣い帳の書き出しファイルではありません");
  const o = raw as Record<string, unknown>;
  const next: OkoData = { wallets: [...cur.wallets], tx: [...cur.tx], categories: [...cur.categories], settings: cur.settings };
  const added: OkoImportResult = { wallets: 0, tx: 0, categories: 0, skipped: 0 };

  // カテゴリ: 同じ id か同じ名前があればそれを使い、無ければ足す
  const catMap = new Map<string, string>();
  for (const c of (Array.isArray(o.categories) ? o.categories : []) as Record<string, unknown>[]) {
    const id = str(c?.id), name = str(c?.name).trim();
    if (!id || !name) continue;
    const hit = next.categories.find((x) => x.id === id) ?? next.categories.find((x) => x.name === name);
    if (hit) { catMap.set(id, hit.id); continue; }
    next.categories.push({ id, name, color: str(c.color) || PALETTE[next.categories.length % PALETTE.length]! });
    catMap.set(id, id);
    added.categories++;
  }

  // 財布: 同じ id がすでにあれば今のものを残す
  const walletIds = new Set(next.wallets.map((w) => w.id));
  for (const w of o.wallets as Record<string, unknown>[]) {
    const id = str(w?.id);
    if (!id) continue;
    if (walletIds.has(id)) { added.skipped++; continue; }
    next.wallets.push({
      id, name: str(w.name) || "財布", color: str(w.color) || GRAY_HEX,
      inTotal: typeof w.inTotal === "boolean" ? w.inTotal : true,
      createdAt: str(w.createdAt) || new Date().toISOString(),
    });
    walletIds.add(id);
    added.wallets++;
  }

  // 記録: 同じ id がすでにあれば飛ばす。財布が見つからない記録や、金額・日時が読めない記録も飛ばす
  const txIds = new Set(next.tx.map((t) => t.id));
  for (const t of o.tx as Record<string, unknown>[]) {
    const id = str(t?.id), walletId = str(t?.walletId), at = str(t?.at);
    const amount = typeof t?.amount === "number" ? t.amount : Number.NaN;
    if (!id || txIds.has(id)) { added.skipped++; continue; }
    if (!walletIds.has(walletId) || !Number.isFinite(amount) || !at || Number.isNaN(new Date(at).getTime())) { added.skipped++; continue; }
    const kind = TX_KINDS.includes(t.kind as TxKind) ? (t.kind as TxKind) : amount >= 0 ? "in" : "out";
    const tx: Tx = { id, walletId, amount, kind, at };
    if (str(t.memo)) tx.memo = str(t.memo);
    const cat = catMap.get(str(t.categoryId)) ?? (next.categories.some((c) => c.id === str(t.categoryId)) ? str(t.categoryId) : "");
    if (cat) tx.categoryId = cat;
    if (str(t.transferId)) tx.transferId = str(t.transferId);
    next.tx.push(tx);
    txIds.add(id);
    added.tx++;
  }
  return { next, added };
}

/** ファイルの中身を今の記録に足して保存する */
export function importOkozukai(raw: unknown): OkoImportResult {
  let result: OkoImportResult = { wallets: 0, tx: 0, categories: 0, skipped: 0 };
  change((d) => {
    const { next, added } = mergeOkozukai(d, raw);
    d.wallets = next.wallets; d.tx = next.tx; d.categories = next.categories;
    result = added;
  });
  return result;
}
const GRAY_HEX = "#8e8e93";
