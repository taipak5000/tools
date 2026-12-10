// 名簿（meibo/）のデータを直接読み書きする。保存先は名簿本体と同じ
// IndexedDB "meibo" の kv ストア（キー "state"）と、控えの localStorage "meibo:state"。

export type Person = {
  id: string; name: string; kana: string; aliases: string[]; placeIds: string[]; tagIds: string[];
  color: string; birthday: { year: number | null; month: number; day: number } | null; note: string;
  order: number; createdAt: number; updatedAt: number;
};
export type MeiboState = {
  version: number; people: Person[]; places: { id: string; name: string }[]; tags: { id: string; name: string }[];
  ui: Record<string, unknown>;
};

export const MEIBO_COLORS: Record<string, string> = {
  red: "#ff3b30", orange: "#ff9500", yellow: "#ffcc00", green: "#34c759", mint: "#00c7be", teal: "#30b0c7",
  cyan: "#32ade6", blue: "#007aff", indigo: "#5856d6", purple: "#af52de", pink: "#ff2d55", brown: "#a2845e", gray: "#8e8e93",
};

const LS_KEY = "meibo:state";
let dbp: Promise<IDBDatabase | null> | null = null;
function open(): Promise<IDBDatabase | null> {
  if (!dbp) {
    dbp = new Promise((resolve) => {
      const r = indexedDB.open("meibo");
      // まだ無いデータベースをこちらで作ってしまうと、本体側の初期化（ストア作成）が走らなくなる。
      // 新規作成になりそうなときは取り消して「データなし」として扱う
      r.onupgradeneeded = () => { r.transaction?.abort(); };
      r.onsuccess = () => {
        const db = r.result;
        db.onversionchange = () => { db.close(); dbp = null; };
        // 名簿をまだ開いたことがなければストアが無い。そのときは localStorage だけを使う
        if (!db.objectStoreNames.contains("kv")) { db.close(); dbp = null; resolve(null); return; }
        resolve(db);
      };
      r.onerror = () => { dbp = null; resolve(null); };
      r.onblocked = () => { dbp = null; resolve(null); };
    });
  }
  return dbp;
}

function empty(): MeiboState {
  return { version: 1, people: [], places: [], tags: [], ui: { sort: "manual", groupByPlace: false, showKana: false, birthdayBanner: true } };
}

export async function loadMeibo(): Promise<MeiboState> {
  const db = await open();
  let raw: Partial<MeiboState> | null = null;
  if (db) {
    raw = await new Promise((res) => {
      const q = db.transaction("kv", "readonly").objectStore("kv").get("state");
      q.onsuccess = () => res((q.result as Partial<MeiboState>) ?? null);
      q.onerror = () => res(null);
    });
  }
  if (!raw) { try { raw = JSON.parse(localStorage.getItem(LS_KEY) || "null"); } catch { raw = null; } }
  const s = empty();
  if (!raw) return s;
  s.ui = { ...s.ui, ...(raw.ui ?? {}) };
  s.places = (raw.places ?? []).filter((g) => g?.name);
  s.tags = (raw.tags ?? []).filter((g) => g?.name);
  s.people = (raw.people ?? []).filter((p) => p?.name).map((p, i) => ({
    ...p, kana: p.kana ?? "", aliases: p.aliases ?? [], placeIds: p.placeIds ?? [], tagIds: p.tagIds ?? [],
    color: p.color ?? "", birthday: p.birthday?.month ? p.birthday : null, note: p.note ?? "",
    order: typeof p.order === "number" ? p.order : i, createdAt: p.createdAt ?? Date.now(), updatedAt: p.updatedAt ?? Date.now(),
  }));
  return s;
}

async function saveMeibo(s: MeiboState) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch { /* noop */ }
  const db = await open();
  if (db) {
    await new Promise<void>((res, rej) => {
      const tx = db.transaction("kv", "readwrite");
      tx.objectStore("kv").put(s, "state");
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }
  window.dispatchEvent(new CustomEvent(TOOL_CHANGED, { detail: "meibo" }));
}

export const TOOL_CHANGED = "life:tool-changed";

/** 検索用の正規化（名簿本体と同じ：NFKC・小文字・カタカナ→ひらがな・空白除去） */
export function norm(s: unknown) {
  return String(s ?? "").normalize("NFKC").toLowerCase()
    .replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60)).replace(/[\s　]+/g, "");
}
export function searchPeople(s: MeiboState, q: string): Person[] {
  const tokens = q.normalize("NFKC").split(/[\s　]+/).map(norm).filter(Boolean);
  if (!tokens.length) return [];
  return s.people.filter((p) => {
    const hay = norm([p.name, p.kana, ...p.aliases, p.note,
      ...p.tagIds.map((id) => s.tags.find((t) => t.id === id)?.name),
      ...p.placeIds.map((id) => s.places.find((t) => t.id === id)?.name)].join(" "));
    return tokens.every((t) => hay.includes(t));
  }).sort((a, b) => a.order - b.order);
}

export function daysUntilBirthday(b: Person["birthday"], now = new Date()): number | null {
  if (!b || !b.month || !b.day) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const at = (y: number) => {
    const d = new Date(y, b.month - 1, b.day);
    return d.getMonth() !== b.month - 1 ? new Date(y, b.month, 0) : d; // 2/29 → 2/28
  };
  let next = at(today.getFullYear());
  if (next < today) next = at(today.getFullYear() + 1);
  return Math.round((next.getTime() - today.getTime()) / 86400000);
}

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));

export async function addPerson(input: { name: string; kana: string; aliases: string[]; note: string; birthday: Person["birthday"] }) {
  const s = await loadMeibo();
  const now = Date.now();
  const order = s.people.reduce((m, p) => Math.max(m, p.order), -1) + 1;
  s.people.push({ id: uid(), createdAt: now, updatedAt: now, order, placeIds: [], tagIds: [], color: "", ...input });
  await saveMeibo(s);
}
export async function updatePersonNote(id: string, note: string) {
  const s = await loadMeibo();
  const p = s.people.find((x) => x.id === id);
  if (!p) throw new Error("見つかりません");
  p.note = note;
  p.updatedAt = Date.now();
  await saveMeibo(s);
}
