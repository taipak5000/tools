// マイライフホームのデータ層（端末内保存版）。
// 元はサーバーアクション＋SQLiteだったものを、同じ関数名・同じ戻り値のまま
// ブラウザの IndexedDB に置き換えている。画面側のコードは元のまま動く。
// データベース名 "mairaihuhomu" は、ハブの「バックアップ」で他のツールと一緒に書き出される。

export type BirdColor = "normal" | "lutino" | "whiteface";
export type NoteKindT = "list" | "review" | "travel" | "attendance";

export type SettingsOut = {
  charName: string;
  charStatus: string;
  greeting: string;
  birdColor: BirdColor;
  snsName: string;
  profileIntro: string;
  avatarUrl: string | null;
  colorHome: string;
  colorSns: string;
  colorDiary: string;
  colorBudget: string;
};

type Row = { id: number } & Record<string, unknown>;
type Ok = { ok: true };
const OK: Ok = { ok: true };

const DEFAULTS: Record<string, string> = {
  charName: "オカメちゃん",
  charStatus: "ごきげんだよ",
  greeting: "おはよう♪　今日もいっしょに過ごそうね。",
  birdColor: "normal",
  snsName: "マイッター",
  profileIntro: "",
  avatarKey: "",
  // 画面ごとの色は、何も選んでいなければきろくカレンダーで選んだアクセント色（var(--accent)）に合わせる
  colorHome: "",
  colorSns: "",
  colorDiary: "",
  colorBudget: "",
};
/** 以前の初期色のまま変えていなかった場合も、共通のアクセント色に合わせる */
const OLD_DEFAULT_COLORS = new Set(["#7d9bb5", "#6aa6c9", "#8a7ba6", "#b57d88"]);
const THEME_ACCENT = "var(--accent)";
function themeColor(v: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(v) && !OLD_DEFAULT_COLORS.has(v.toLowerCase()) ? v : THEME_ACCENT;
}

import { kiroku } from "./kirokuStore";
import { notifyOko } from "./walletStore";

// ---------- IndexedDB ----------
const DB_NAME = "mairaihuhomu";
const TABLES = [
  "settings", "homeDays", "posts", "bookmarks", "schedules",
  "dayRecords", "diaryEntries", "healthRecords", "expenses", "notes",
] as const;
type TableName = (typeof TABLES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains("tables")) db.createObjectStore("tables");
        if (!db.objectStoreNames.contains("blobs")) db.createObjectStore("blobs");
      };
      r.onsuccess = () => {
        const db = r.result;
        // バックアップ復元などで別の場所から削除されるときは閉じて譲る
        db.onversionchange = () => { db.close(); dbPromise = null; cache = null; };
        resolve(db);
      };
      r.onerror = () => reject(r.error);
    });
  }
  return dbPromise;
}
function idb<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return openDb().then((db) => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result as T);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

type TableData = { rows: Row[]; nextId: number };
let cache: Map<TableName, TableData> | null = null;

async function table(name: TableName): Promise<TableData> {
  if (!cache) cache = new Map();
  let t = cache.get(name);
  if (!t) {
    const stored = await idb<TableData | undefined>("tables", "readonly", (s) => s.get(name));
    t = stored ?? { rows: [], nextId: 1 };
    cache.set(name, t);
  }
  return t;
}
async function save(name: TableName): Promise<void> {
  const t = await table(name);
  await idb("tables", "readwrite", (s) => s.put(t, name));
}
async function insert(name: TableName, values: Record<string, unknown>): Promise<number> {
  const t = await table(name);
  const id = t.nextId++;
  t.rows.push({ ...values, id });
  await save(name);
  return id;
}
async function update(name: TableName, id: number, values: Record<string, unknown>): Promise<void> {
  const t = await table(name);
  const row = t.rows.find((r) => r.id === id);
  if (row) Object.assign(row, values);
  await save(name);
}
async function remove(name: TableName, id: number): Promise<void> {
  const t = await table(name);
  t.rows = t.rows.filter((r) => r.id !== id);
  await save(name);
}
async function upsertBy(name: TableName, field: string, value: string, values: Record<string, unknown>): Promise<void> {
  const t = await table(name);
  const row = t.rows.find((r) => r[field] === value);
  if (row) { Object.assign(row, values); await save(name); }
  else await insert(name, { [field]: value, ...values });
}
async function rows<T>(name: TableName): Promise<(T & Row)[]> {
  return (await table(name)).rows.slice() as (T & Row)[];
}

const cmp = (a: unknown, b: unknown) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);
const nowIso = () => new Date().toISOString();

// ---------- 画像（Blob） ----------
const urlCache = new Map<string, string>();
async function blobUrl(key: string | null | undefined): Promise<string | null> {
  if (!key) return null;
  const hit = urlCache.get(key);
  if (hit) return hit;
  const blob = await idb<Blob | undefined>("blobs", "readonly", (s) => s.get(key));
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urlCache.set(key, url);
  return url;
}
async function storeImage(dataBase64: string, mimeType: string): Promise<string> {
  const key = `img/${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const bin = atob(dataBase64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  await idb("blobs", "readwrite", (s) => s.put(new Blob([bytes], { type: mimeType }), key));
  return key;
}

// ---------- 設定 ----------
async function loadSettings(): Promise<SettingsOut> {
  const map = new Map((await rows<{ key: string; value: string }>("settings")).map((r) => [r.key, r.value]));
  const get = (k: string) => map.get(k) ?? DEFAULTS[k] ?? "";
  const b = get("birdColor");
  return {
    charName: get("charName"),
    charStatus: get("charStatus"),
    greeting: get("greeting"),
    birdColor: b === "lutino" || b === "whiteface" ? b : "normal",
    snsName: get("snsName"),
    profileIntro: get("profileIntro"),
    avatarUrl: await blobUrl(get("avatarKey")),
    colorHome: themeColor(get("colorHome")),
    colorSns: themeColor(get("colorSns")),
    colorDiary: themeColor(get("colorDiary")),
    colorBudget: themeColor(get("colorBudget")),
  };
}
async function setSetting(key: string, value: string) {
  await upsertBy("settings", "key", key, { value });
}

type Upload = { dataBase64: string; mimeType: string };
type Schedule = { id: number; date: string; time: string; title: string };
type DayRecord = { id: number; date: string; timeLabel: string; text: string };
type Post = { id: number; body: string; imageUrl: string | null; starred: boolean; createdAt: string };
type Bookmark = { id: number; title: string; url: string; genre: string; imageUrl: string | null; createdAt: string };
export type Expense = {
  id: number; date: string; category: string; amount: number; memo: string;
  /** お小遣い帳の財布から払った支出なら、その財布と記録のID */
  walletId: string | null; walletName: string | null; txId: string | null;
};

// ---------- 財布の記録（以前のお小遣い帳と同じ localStorage の okozukai.v1 を直接読み書きする） ----------
const OKO_KEY = "okozukai.v1";
type OkoWallet = { id: string; name: string; color: string; inTotal: boolean; createdAt: string };
type OkoTx = { id: string; walletId: string; amount: number; kind: "in" | "out" | "transfer" | "adjust"; memo?: string; at: string; categoryId?: string; transferId?: string };
type OkoCat = { id: string; name: string; color: string };
type OkoStore = { version?: number; wallets: OkoWallet[]; tx: OkoTx[]; categories: OkoCat[]; settings: Record<string, unknown> };
const OKO_DEFAULT_CATS = ["食費", "おやつ・ジュース", "ゲーム", "本・マンガ", "交通費", "服・小物", "お小遣い", "プレゼント", "その他"];
const OKO_PALETTE = ["#ff3b30", "#ff9500", "#ffcc00", "#34c759", "#00c7be", "#30b0c7", "#007aff", "#5856d6", "#af52de", "#ff2d55", "#a2845e", "#8e8e93", "#1c1c1e", "#6b8e23"];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function okoLoad(): OkoStore {
  let data: Partial<OkoStore> = {};
  try { data = JSON.parse(localStorage.getItem(OKO_KEY) || "{}") as Partial<OkoStore>; } catch { /* 壊れたデータは空扱い */ }
  return {
    wallets: Array.isArray(data.wallets) ? data.wallets : [],
    tx: Array.isArray(data.tx) ? data.tx : [],
    categories: Array.isArray(data.categories) ? data.categories
      : OKO_DEFAULT_CATS.map((name, i) => ({ id: uid(), name, color: OKO_PALETTE[(i * 3) % OKO_PALETTE.length]! })),
    settings: data.settings ?? {},
  };
}
function okoSave(st: OkoStore) {
  // 以前のお小遣い帳と同じ形で保存する。家計簿の財布・グラフ・集計の画面にもすぐ反映する
  localStorage.setItem(OKO_KEY, JSON.stringify({ version: 2, wallets: st.wallets, tx: st.tx, categories: st.categories, settings: st.settings, savedAt: new Date().toISOString() }));
  notifyOko();
}
function okoCategoryId(st: OkoStore, name: string): string {
  const hit = st.categories.find((c) => c.name === name);
  if (hit) return hit.id;
  const c = { id: uid(), name, color: OKO_PALETTE[st.categories.length % OKO_PALETTE.length]! };
  st.categories.push(c);
  return c.id;
}
const pad2 = (n: number) => String(n).padStart(2, "0");
const localDate = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
// 日付だけの入力は、お小遣い帳では昼12時の記録として扱う（今日なら今の時刻）
function dateToAt(date: string, prevAt?: string): string {
  if (prevAt && localDate(prevAt) === date) return prevAt;
  const [y, m, d] = date.split("-").map(Number);
  const now = new Date();
  const at = localDate(now.toISOString()) === date ? now : new Date(y!, m! - 1, d!, 12, 0, 0);
  return at.toISOString();
}

// 財布を選ばずに記録した支出の入れ先。合計残高には含めない
const NO_WALLET_ID = "life-no-wallet";
function okoNoWallet(st: OkoStore): string {
  if (!st.wallets.some((w) => w.id === NO_WALLET_ID)) {
    st.wallets.push({ id: NO_WALLET_ID, name: "財布なし（家計簿の記録）", color: "#8e8e93", inTotal: false, createdAt: new Date().toISOString() });
  }
  return NO_WALLET_ID;
}
// 以前の家計簿だけの支出（IndexedDB の expenses）を、お小遣い帳の「財布なし」へ一度だけ移す。
// 記録のIDを固定にしているので、途中で止まっても二重には入らない。移した元の行は _moved に残す
let migrating: Promise<void> | null = null;
function migrateExpenses(): Promise<void> {
  if (!migrating) migrating = (async () => {
    const t = await table("expenses");
    if (t.rows.length === 0) return;
    const st = okoLoad();
    const have = new Set(st.tx.map((x) => x.id));
    for (const r of t.rows as (Row & { date: string; category: string; amount: number; memo: string; createdAt?: string })[]) {
      const id = `life-exp-${r.id}`;
      if (have.has(id)) continue;
      st.tx.push({ id, walletId: okoNoWallet(st), amount: -Math.round(Number(r.amount) || 0), kind: "out", memo: String(r.memo ?? ""), at: dateToAt(String(r.date)), categoryId: okoCategoryId(st, String(r.category || "その他")) });
    }
    okoSave(st);
    await keepMoved("expenses", t.rows);
    t.rows = [];
    await save("expenses");
  })().finally(() => { migrating = null; });
  return migrating;
}
// 以前の日記の「記録」（dayRecords）を、きろくカレンダーのその日の追加メモへ一度だけ移す
let movingRecords: Promise<void> | null = null;
export function migrateRecords(): Promise<void> {
  if (!movingRecords) movingRecords = (async () => {
    const t = await table("dayRecords");
    if (t.rows.length === 0) return;
    const items = (t.rows as (Row & { date: string; timeLabel?: string; text: string; createdAt?: string })[]).map((r) => ({
      date: String(r.date), id: `life-rec-${r.id}`,
      text: [String(r.timeLabel ?? "").trim(), String(r.text ?? "")].filter(Boolean).join("　"),
      createdAt: r.createdAt ? new Date(r.createdAt).getTime() : Date.now(),
    }));
    await kiroku.importNotes(items);
    await keepMoved("dayRecords", t.rows);
    t.rows = [];
    await save("dayRecords");
  })().finally(() => { movingRecords = null; });
  return movingRecords;
}
/** 別のツールへ移した行の控え（バックアップにも含まれる） */
async function keepMoved(name: string, list: Row[]) {
  const key = `_moved_${name}`;
  const prev = (await idb<Row[] | undefined>("tables", "readonly", (s) => s.get(key))) ?? [];
  await idb("tables", "readwrite", (s) => s.put([...prev, ...list], key));
}
function okoExpenses(month: string): Expense[] {
  const st = okoLoad();
  const out: Expense[] = [];
  st.tx.forEach((t, i) => {
    if (t.kind !== "out" || t.amount >= 0) return;
    const date = localDate(t.at);
    if (!date.startsWith(month + "-")) return;
    const w = st.wallets.find((x) => x.id === t.walletId);
    out.push({
      id: -(i + 1), date, amount: -t.amount, memo: t.memo ?? "",
      category: st.categories.find((c) => c.id === t.categoryId)?.name ?? "その他",
      walletId: t.walletId === NO_WALLET_ID ? null : t.walletId,
      walletName: t.walletId === NO_WALLET_ID ? null : (w?.name ?? "（削除された財布）"), txId: t.id,
    });
  });
  return out;
}
type Note = { id: number; kind: NoteKindT; title: string; body: string; createdAt: string; updatedAt: string };

const sched = (r: Row): Schedule => ({ id: r.id, date: String(r.date), time: String(r.time ?? ""), title: String(r.title) });

export const api = {
  // ---------- settings ----------
  async getSettings(_: Record<string, never>): Promise<SettingsOut> {
    return loadSettings();
  },
  async updateSettings(args: Partial<Omit<SettingsOut, "avatarUrl">>): Promise<SettingsOut> {
    for (const [k, v] of Object.entries(args)) if (typeof v === "string") await setSetting(k, v.trim());
    return loadSettings();
  },
  async setAvatar(args: Upload): Promise<{ avatarUrl: string }> {
    const key = await storeImage(args.dataBase64, args.mimeType);
    await setSetting("avatarKey", key);
    return { avatarUrl: (await blobUrl(key)) ?? "" };
  },
  async removeAvatar(_: Record<string, never>): Promise<Ok> {
    await setSetting("avatarKey", "");
    return OK;
  },

  // ---------- home ----------
  async getHomeDay(args: { date: string }) {
    const r = (await rows<{ date: string; weather: string; outfit: string; tickets: number; steps: number }>("homeDays")).find((x) => x.date === args.date);
    return { date: args.date, weather: r?.weather ?? "", outfit: r?.outfit ?? "", tickets: r?.tickets ?? 0, steps: r?.steps ?? 0 };
  },
  async saveHomeDay(args: { date: string; weather: string; outfit: string; tickets: number; steps: number }): Promise<Ok> {
    const { date, ...rest } = args;
    await upsertBy("homeDays", "date", date, rest);
    return OK;
  },

  // ---------- schedules ----------
  async listSchedules(args: { from: string; to: string }): Promise<{ schedules: Schedule[] }> {
    const list = (await rows<Schedule>("schedules"))
      .filter((r) => r.date >= args.from && r.date <= args.to)
      .sort((a, b) => cmp(a.date, b.date) || cmp(a.time, b.time) || a.id - b.id);
    return { schedules: list.map(sched) };
  },
  async addSchedule(args: { date: string; time?: string; title: string }): Promise<{ id: number }> {
    return { id: await insert("schedules", { date: args.date, time: (args.time ?? "").trim(), title: args.title.trim(), createdAt: nowIso() }) };
  },
  async updateSchedule(args: { id: number; date: string; time: string; title: string }): Promise<Ok> {
    await update("schedules", args.id, { date: args.date, time: args.time.trim(), title: args.title.trim() });
    return OK;
  },
  async deleteSchedule(args: { id: number }): Promise<Ok> {
    await remove("schedules", args.id);
    return OK;
  },

  // ---------- diary ----------
  async getDay(args: { date: string }) {
    await migrateRecords().catch(() => { /* きろくカレンダー側に書けなければ次の機会に */ });
    const d = args.date;
    const schedules = (await rows<Schedule>("schedules")).filter((r) => r.date === d).sort((a, b) => cmp(a.time, b.time) || a.id - b.id).map(sched);
    const records: DayRecord[] = (await rows<DayRecord>("dayRecords")).filter((r) => r.date === d)
      .sort((a, b) => cmp(a.timeLabel, b.timeLabel) || a.id - b.id)
      .map((r) => ({ id: r.id, date: r.date, timeLabel: r.timeLabel, text: r.text }));
    const diary = (await rows<{ date: string; mood: string; body: string; weather: string }>("diaryEntries")).find((r) => r.date === d);
    const health = (await rows<{ date: string; weight: number | null; steps: number | null }>("healthRecords")).find((r) => r.date === d);
    return {
      date: d,
      schedules,
      records,
      diary: diary ? { mood: diary.mood, body: diary.body, weather: diary.weather } : null,
      health: health ? { weight: health.weight ?? null, steps: health.steps ?? null } : null,
    };
  },
  async addRecord(args: { date: string; timeLabel?: string; text: string }): Promise<{ id: number }> {
    return { id: await insert("dayRecords", { date: args.date, timeLabel: (args.timeLabel ?? "").trim(), text: args.text.trim(), createdAt: nowIso() }) };
  },
  async updateRecord(args: { id: number; timeLabel: string; text: string }): Promise<Ok> {
    await update("dayRecords", args.id, { timeLabel: args.timeLabel.trim(), text: args.text.trim() });
    return OK;
  },
  async deleteRecord(args: { id: number }): Promise<Ok> {
    await remove("dayRecords", args.id);
    return OK;
  },
  async saveDiary(args: { date: string; mood: string; body: string; weather: string }): Promise<Ok> {
    await upsertBy("diaryEntries", "date", args.date, { mood: args.mood.trim(), body: args.body.trim(), weather: args.weather.trim(), updatedAt: nowIso() });
    return OK;
  },
  async listDiaryDates(args: { limit?: number }) {
    const list = (await rows<{ date: string; mood: string; body: string }>("diaryEntries"))
      .sort((a, b) => cmp(b.date, a.date)).slice(0, args.limit ?? 60)
      .filter((r) => r.body.trim().length > 0 || r.mood.length > 0);
    return { entries: list.map((r) => ({ date: r.date, mood: r.mood, preview: r.body.slice(0, 60) })) };
  },
  async saveHealth(args: { date: string; weight: number | null; steps: number | null }): Promise<Ok> {
    await upsertBy("healthRecords", "date", args.date, { weight: args.weight, steps: args.steps, updatedAt: nowIso() });
    return OK;
  },
  async listHealth(args: { limit?: number }) {
    const list = (await rows<{ date: string; weight: number | null; steps: number | null }>("healthRecords"))
      .sort((a, b) => cmp(b.date, a.date)).slice(0, args.limit ?? 30);
    return { records: list.map((r) => ({ date: r.date, weight: r.weight ?? null, steps: r.steps ?? null })) };
  },

  // ---------- SNS ----------
  async uploadImage(args: Upload): Promise<{ key: string; url: string }> {
    const key = await storeImage(args.dataBase64, args.mimeType);
    return { key, url: (await blobUrl(key)) ?? "" };
  },
  async listPosts(args: { limit?: number }): Promise<{ posts: Post[] }> {
    const list = (await rows<{ body: string; imageKey: string | null; imageUrl: string | null; starred: number; createdAt: string }>("posts"))
      .sort((a, b) => b.id - a.id).slice(0, args.limit ?? 50);
    const posts = await Promise.all(list.map(async (r) => ({
      id: r.id, body: r.body,
      imageUrl: r.imageKey ? await blobUrl(r.imageKey) : r.imageUrl ?? null,
      starred: r.starred === 1, createdAt: r.createdAt,
    })));
    return { posts };
  },
  async addPost(args: { body: string; imageKey?: string | null; imageUrl?: string | null }): Promise<{ id: number }> {
    return { id: await insert("posts", { body: args.body.trim(), imageKey: args.imageKey ?? null, imageUrl: args.imageUrl ?? null, starred: 0, createdAt: nowIso() }) };
  },
  async updatePost(args: { id: number; body: string }): Promise<Ok> {
    await update("posts", args.id, { body: args.body.trim() });
    return OK;
  },
  async togglePostStar(args: { id: number }): Promise<{ starred: boolean }> {
    const r = (await rows<{ starred: number }>("posts")).find((x) => x.id === args.id);
    if (!r) throw new Error("投稿が見つかりません");
    const next = r.starred === 1 ? 0 : 1;
    await update("posts", args.id, { starred: next });
    return { starred: next === 1 };
  },
  async deletePost(args: { id: number }): Promise<Ok> {
    await remove("posts", args.id);
    return OK;
  },
  async listPostImages(args: { limit?: number }) {
    const list = (await rows<{ imageKey: string | null; imageUrl: string | null; createdAt: string }>("posts"))
      .sort((a, b) => b.id - a.id).slice(0, args.limit ?? 120).filter((r) => r.imageKey || r.imageUrl);
    const images = await Promise.all(list.map(async (r) => ({
      postId: r.id,
      imageUrl: (r.imageKey ? await blobUrl(r.imageKey) : r.imageUrl) ?? "",
      createdAt: r.createdAt,
    })));
    return { images: images.filter((i) => i.imageUrl) };
  },
  async listBookmarks(args: { query?: string; genre?: string }): Promise<{ bookmarks: Bookmark[] }> {
    const q = (args.query ?? "").trim().toLowerCase();
    const g = (args.genre ?? "").trim();
    const list = (await rows<{ title: string; url: string; genre: string; imageKey: string | null; createdAt: string }>("bookmarks"))
      .filter((r) => (!g || r.genre === g) && (!q || r.title.toLowerCase().includes(q)))
      .sort((a, b) => b.id - a.id).slice(0, 300);
    const bookmarks = await Promise.all(list.map(async (r) => ({
      id: r.id, title: r.title, url: r.url, genre: r.genre,
      imageUrl: await blobUrl(r.imageKey), createdAt: r.createdAt,
    })));
    return { bookmarks };
  },
  async addBookmark(args: { title: string; url: string; genre: string; imageKey?: string | null }): Promise<{ id: number }> {
    return { id: await insert("bookmarks", { title: args.title.trim(), url: args.url.trim(), genre: args.genre.trim(), imageKey: args.imageKey ?? null, createdAt: nowIso() }) };
  },
  async updateBookmark(args: { id: number; title: string; url: string; genre: string }): Promise<Ok> {
    await update("bookmarks", args.id, { title: args.title.trim(), url: args.url.trim(), genre: args.genre.trim() });
    return OK;
  },
  async deleteBookmark(args: { id: number }): Promise<Ok> {
    await remove("bookmarks", args.id);
    return OK;
  },

  // ---------- budget ----------
  // 家計簿の支出はすべてお小遣い帳（okozukai.v1）に入る。財布を選ばない支出は「財布なし」の財布
  //（合計に含めない）に入れるので、お小遣い帳の集計・検索にもそのまま出る。
  async listExpenses(args: { month: string }): Promise<{ expenses: Expense[] }> {
    await migrateExpenses();
    const list = okoExpenses(args.month).sort((a, b) => cmp(a.date, b.date) || a.id - b.id);
    return { expenses: list };
  },
  /** お小遣い帳のカテゴリ（家計簿の記録フォームで選ぶ） */
  async listCategories(_: Record<string, never>): Promise<{ categories: { id: string; name: string; color: string }[] }> {
    return { categories: okoLoad().categories.map((c) => ({ id: c.id, name: c.name, color: c.color })) };
  },
  async addExpense(args: { date: string; category: string; amount: number; memo?: string; walletId?: string | null }): Promise<{ id: number }> {
    if (!(args.amount >= 1)) throw new Error("金額を入れてください");
    const st = okoLoad();
    const walletId = args.walletId || okoNoWallet(st);
    if (!st.wallets.some((w) => w.id === walletId)) throw new Error("財布が見つかりません");
    st.tx.push({ id: uid(), walletId, amount: -Math.round(args.amount), kind: "out", memo: (args.memo ?? "").trim(), at: dateToAt(args.date), categoryId: okoCategoryId(st, args.category.trim() || "その他") });
    okoSave(st);
    return { id: -1 };
  },
  async updateExpense(args: { id: number; txId?: string | null; date: string; category: string; amount: number; memo: string; walletId?: string | null }): Promise<Ok> {
    if (!(args.amount >= 1)) throw new Error("金額を入れてください");
    const st = okoLoad();
    const t = st.tx.find((x) => x.id === args.txId);
    if (!t) throw new Error("お小遣い帳の記録が見つかりません");
    const walletId = args.walletId || okoNoWallet(st);
    Object.assign(t, { walletId, amount: -Math.round(args.amount), memo: args.memo.trim(), at: dateToAt(args.date, t.at), categoryId: okoCategoryId(st, args.category.trim() || "その他") });
    okoSave(st);
    return OK;
  },
  async deleteExpense(args: { id: number; txId?: string | null }): Promise<Ok> {
    const st = okoLoad();
    st.tx = st.tx.filter((x) => x.id !== args.txId);
    okoSave(st);
    return OK;
  },
  /** お小遣い帳の財布と残高、今月の入出金 */
  async listWallets(args: { month: string }) {
    await migrateExpenses();
    const st = okoLoad();
    const wallets = st.wallets.filter((w) => w.id !== NO_WALLET_ID).map((w) => {
      let inc = 0, exp = 0, balance = 0;
      for (const t of st.tx) {
        if (t.walletId !== w.id) continue;
        balance += t.amount;
        if (t.kind === "transfer" || t.kind === "adjust" || !localDate(t.at).startsWith(args.month + "-")) continue;
        if (t.amount > 0) inc += t.amount; else exp -= t.amount;
      }
      return { id: w.id, name: w.name, color: w.color, inTotal: w.inTotal, balance, inc, exp };
    });
    return { wallets, total: wallets.filter((w) => w.inTotal).reduce((s2, w) => s2 + w.balance, 0) };
  },
  async addIncome(args: { walletId: string; date: string; amount: number; memo: string }): Promise<Ok> {
    if (!(args.amount >= 1)) throw new Error("金額を入れてください");
    const st = okoLoad();
    if (!st.wallets.some((w) => w.id === args.walletId)) throw new Error("財布が見つかりません");
    st.tx.push({ id: uid(), walletId: args.walletId, amount: Math.round(args.amount), kind: "in", memo: args.memo.trim(), at: dateToAt(args.date) });
    okoSave(st);
    return OK;
  },

  // ---------- notes ----------
  async listNotes(args: { kind: NoteKindT }): Promise<{ notes: Note[] }> {
    const list = (await rows<Note>("notes")).filter((r) => r.kind === args.kind).sort((a, b) => b.id - a.id).slice(0, 300);
    return { notes: list.map((r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, createdAt: r.createdAt, updatedAt: r.updatedAt })) };
  },
  async addNote(args: { kind: NoteKindT; title: string; body?: string }): Promise<{ id: number }> {
    const t = nowIso();
    return { id: await insert("notes", { kind: args.kind, title: args.title.trim(), body: (args.body ?? "").trim(), createdAt: t, updatedAt: t }) };
  },
  async updateNote(args: { id: number; title: string; body: string }): Promise<Ok> {
    await update("notes", args.id, { title: args.title.trim(), body: args.body.trim(), updatedAt: nowIso() });
    return OK;
  },
  async deleteNote(args: { id: number }): Promise<Ok> {
    await remove("notes", args.id);
    return OK;
  },
};

type Api = typeof api;
export type ApiResponse<_A, K extends keyof Api> = Awaited<ReturnType<Api[K]>>;
export type ApiRequest<_A, K extends keyof Api> = Parameters<Api[K]>[0];
