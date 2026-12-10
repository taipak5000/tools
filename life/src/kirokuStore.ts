// きろくカレンダー（kiroku-calendar/）のデータを、同じ IndexedDB（kirokuCalendarDB）から直接読み書きする。
// 保存の形はきろくカレンダー本体と同じにしてあるので、どちらで記録しても両方に出る。

const DB_NAME = "kirokuCalendarDB";

export type MedStatus = "taken" | "skipped";
export type Timing = { id: string; label: string };
export type Medication = {
  id: number; name: string; unit?: string; dailyDose: number; stockQuantity: number; stockDate: string;
  timings?: Timing[];
};
export type Shift = {
  jobId: number; jobName: string; color?: string; payType?: "hourly" | "monthly";
  start?: string; end?: string; breakMin?: number; hours?: number; pay?: number; monthlySalary?: number;
};
export type Entry = {
  date: string;
  medication?: MedStatus | null;
  medStatus?: Record<string, MedStatus>;
  medTimingStatus?: Record<string, Record<string, MedStatus>>;
  note?: string;
  extraNotes?: { id: string; text: string; createdAt: number }[];
  shifts?: Shift[];
  hasMedia?: boolean;
};
export type MediaInfo = { id: number; type: string; url: string; caption: string };

let dbp: Promise<IDBDatabase | null> | null = null;
function open(): Promise<IDBDatabase | null> {
  if (!dbp) {
    dbp = new Promise((resolve) => {
      // 版を指定せずに開く。まだ一度も使っていなければストアが無いので「データなし」として扱う
      const r = indexedDB.open(DB_NAME);
      // まだ無いデータベースをこちらで作ってしまうと、本体側の初期化（ストア作成）が走らなくなる。
      // 新規作成になりそうなときは取り消して「データなし」として扱う
      r.onupgradeneeded = () => { r.transaction?.abort(); };
      r.onsuccess = () => {
        const db = r.result;
        db.onversionchange = () => { db.close(); dbp = null; };
        if (!db.objectStoreNames.contains("entries")) { db.close(); dbp = null; resolve(null); return; }
        resolve(db);
      };
      r.onerror = () => { dbp = null; resolve(null); };
      r.onblocked = () => { dbp = null; resolve(null); };
    });
  }
  return dbp;
}
function req<T>(r: IDBRequest): Promise<T> {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result as T); r.onerror = () => rej(r.error); });
}
async function getAll<T>(store: string, range?: IDBKeyRange): Promise<T[]> {
  const db = await open();
  if (!db || !db.objectStoreNames.contains(store)) return [];
  return req<T[]>(db.transaction(store, "readonly").objectStore(store).getAll(range));
}

export const pad2 = (n: number) => String(n).padStart(2, "0");
const keyOf = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayKey = () => keyOf(new Date());
function addDays(key: string, n: number) {
  const [y, m, d] = key.split("-").map(Number);
  return keyOf(new Date(y!, m! - 1, d! + n));
}
function daysBetween(a: string, b: string) {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2!, m2! - 1, d2!) - Date.UTC(y1!, m1! - 1, d1!)) / 86400000);
}

// ---------- 服薬の判定（きろくカレンダー本体と同じ規則） ----------
export function medStatusForDay(e: Entry | null, medId: number): MedStatus | null {
  if (!e) return null;
  if (e.medStatus && Object.prototype.hasOwnProperty.call(e.medStatus, medId)) return e.medStatus[medId] ?? null;
  if (!e.medStatus || Object.keys(e.medStatus).length === 0) return e.medication ?? null;
  return null;
}
export function timingStatus(e: Entry | null, medId: number, timingId: string): MedStatus | null {
  return e?.medTimingStatus?.[medId]?.[timingId] ?? null;
}
function hasTimingRecords(e: Entry | null, medId: number) {
  return !!(e?.medTimingStatus?.[medId] && Object.keys(e.medTimingStatus[medId]!).length > 0);
}
function consumption(e: Entry, med: Medication) {
  const dose = Number(med.dailyDose) || 0;
  if (!med.timings?.length || !hasTimingRecords(e, med.id)) return medStatusForDay(e, med.id) === "taken" ? dose : 0;
  const per = dose / med.timings.length;
  return med.timings.reduce((s, t) => s + (e.medTimingStatus![med.id]![t.id] === "taken" ? per : 0), 0);
}

export const kiroku = {
  async available(): Promise<boolean> {
    return !!(await open());
  },
  async getDay(date: string) {
    const db = await open();
    if (!db) return { exists: false, entry: null as Entry | null, meds: [] as (Medication & { daysLeft: number | null; currentStock: number | null })[], media: [] as MediaInfo[] };
    const entry = (await req<Entry | undefined>(db.transaction("entries", "readonly").objectStore("entries").get(date))) ?? null;
    const medsRaw = await getAll<Medication>("medications");
    const today = todayKey();
    const meds = await Promise.all(medsRaw.map(async (m) => {
      const dose = Number(m.dailyDose) || 0;
      if (dose <= 0 || !m.stockDate) return { ...m, daysLeft: null, currentStock: null };
      let bal = Number(m.stockQuantity) || 0;
      let runOut: string | null = null;
      if (m.stockDate <= today) {
        for (const e of await getAll<Entry>("entries", IDBKeyRange.bound(m.stockDate, today))) {
          bal -= consumption(e, m);
          if (bal <= 0 && runOut === null) runOut = e.date;
        }
      }
      if (runOut === null) runOut = addDays(today, Math.floor(bal / dose));
      return { ...m, daysLeft: daysBetween(today, runOut), currentStock: Math.max(0, Math.round(bal * 10) / 10) };
    }));
    let media: MediaInfo[] = [];
    if (db.objectStoreNames.contains("media")) {
      const store = db.transaction("media", "readonly").objectStore("media");
      const list = store.indexNames.contains("date")
        ? await req<{ id: number; type: string; blob: Blob; caption?: string }[]>(store.index("date").getAll(date))
        : [];
      media = list.map((x) => ({ id: x.id, type: x.type, caption: x.caption ?? "", url: mediaUrl(x.id, x.blob) }));
    }
    return { exists: true, entry, meds, media };
  },
  /** 服薬の記録を切り替える。timingId を渡すとタイミングごと、無ければ薬ごと */
  async setMed(date: string, medId: number, timingId: string | null, status: MedStatus | null) {
    const db = await open();
    if (!db) throw new Error("きろくカレンダーのデータがありません");
    const allMeds = await getAll<Medication>("medications");
    const tx = db.transaction("entries", "readwrite");
    const store = tx.objectStore("entries");
    const e: Entry = (await req<Entry | undefined>(store.get(date))) ?? { date, medication: null, medStatus: {}, medTimingStatus: {}, note: "", extraNotes: [], shifts: [], hasMedia: false };
    // 旧形式の一括フラグ（全部の薬に共通）が残っている日は、薬ごとの記録へ展開してから書き換える
    if (!timingId && e.medication && (!e.medStatus || Object.keys(e.medStatus).length === 0)) {
      e.medStatus = {};
      for (const m of allMeds) e.medStatus[m.id] = e.medication;
    }
    if (timingId) {
      e.medTimingStatus = e.medTimingStatus ?? {};
      const forMed = (e.medTimingStatus[medId] = e.medTimingStatus[medId] ?? {});
      if (status) forMed[timingId] = status; else delete forMed[timingId];
    } else {
      e.medStatus = e.medStatus ?? {};
      if (status) e.medStatus[medId] = status; else delete e.medStatus[medId];
    }
    store.put(e);
    await new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
    notifyChanged();
  },
  async setNote(date: string, note: string) {
    const db = await open();
    if (!db) throw new Error("きろくカレンダーのデータがありません");
    const tx = db.transaction("entries", "readwrite");
    const store = tx.objectStore("entries");
    const e: Entry = (await req<Entry | undefined>(store.get(date))) ?? { date, medication: null, medStatus: {}, medTimingStatus: {}, note: "", extraNotes: [], shifts: [], hasMedia: false };
    e.note = note;
    store.put(e);
    await new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
    notifyChanged();
  },
  /** 月ごとの「記録がある日」（日記のカレンダーの印用） */
  async monthMarks(month: string) {
    const list = await getAll<Entry>("entries", IDBKeyRange.bound(month + "-01", month + "-31"));
    return list.map((e) => e.date);
  },
};

const urls = new Map<number, string>();
function mediaUrl(id: number, blob: Blob) {
  let u = urls.get(id);
  if (!u) { u = URL.createObjectURL(blob); urls.set(id, u); }
  return u;
}

// 開いたままのきろくカレンダー画面に、こちらで書き換えたことを知らせる（次に表示するとき読み込み直す）
function notifyChanged() { window.dispatchEvent(new CustomEvent("life:tool-changed", { detail: "kiroku-calendar" })); }
