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
  jobId: number; jobName: string; color?: string; payType?: "hourly" | "monthly"; hourlyWage?: number;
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
export type MediaInfo = { id: number; type: string; url: string; caption: string; noteId: string | null };
export type Job = {
  id: number; name: string; color?: string; payType?: "hourly" | "monthly";
  hourlyWage?: number | null; monthlySalary?: number | null;
  defaultStart?: string; defaultEnd?: string; defaultBreakMin?: number;
};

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
// 書き込むときだけ使う。まだきろくカレンダーを開いたことがなくても、本体と同じストア構成でデータベースを作る
//（本体は開くときにストアの有無を確かめてから作るので、こちらで先に作っても問題ない）
async function ensure(): Promise<IDBDatabase> {
  const have = await open();
  if (have) return have;
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 3);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains("entries")) d.createObjectStore("entries", { keyPath: "date" });
      if (!d.objectStoreNames.contains("media")) d.createObjectStore("media", { keyPath: "id", autoIncrement: true }).createIndex("date", "date", { unique: false });
      if (!d.objectStoreNames.contains("jobs")) d.createObjectStore("jobs", { keyPath: "id", autoIncrement: true });
      if (!d.objectStoreNames.contains("medications")) d.createObjectStore("medications", { keyPath: "id", autoIncrement: true });
      if (!d.objectStoreNames.contains("settings")) d.createObjectStore("settings", { keyPath: "key" });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  db.close();
  dbp = null;
  const again = await open();
  if (!again) throw new Error("きろくカレンダーのデータを用意できませんでした");
  return again;
}
const emptyEntry = (date: string): Entry => ({ date, medication: null, medStatus: {}, medTimingStatus: {}, note: "", extraNotes: [], shifts: [], hasMedia: false });
/** その日の記録を読み、fn で書き換えて保存する */
async function editEntry(date: string, fn: (e: Entry) => void) {
  const db = await ensure();
  const tx = db.transaction("entries", "readwrite");
  const store = tx.objectStore("entries");
  const e: Entry = (await req<Entry | undefined>(store.get(date))) ?? emptyEntry(date);
  e.extraNotes = e.extraNotes ?? [];
  e.shifts = e.shifts ?? [];
  fn(e);
  store.put(e);
  await new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
  notifyChanged();
}
const newNoteId = () => "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export function computeShiftHours(start: string, end: string, breakMin: number) {
  const [sh = 0, sm = 0] = start.split(":").map(Number);
  const [eh = 0, em = 0] = end.split(":").map(Number);
  const s0 = sh * 60 + sm;
  let e0 = eh * 60 + em;
  if (e0 <= s0) e0 += 24 * 60;
  return Math.max(0, e0 - s0 - (Number(breakMin) || 0)) / 60;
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
        ? await req<{ id: number; type: string; blob: Blob; caption?: string; noteId?: string | null }[]>(store.index("date").getAll(date))
        : [];
      media = list.map((x) => ({ id: x.id, type: x.type, caption: x.caption ?? "", url: mediaUrl(x.id, x.blob), noteId: x.noteId ?? null }));
    }
    return { exists: true, entry, meds, media };
  },
  /** 服薬の記録を切り替える。timingId を渡すとタイミングごと、無ければ薬ごと */
  async setMed(date: string, medId: number, timingId: string | null, status: MedStatus | null) {
    const db = await ensure();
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
    await editEntry(date, (e) => { e.note = note; });
  },
  /** 追加メモ（きろくカレンダーの「＋ メモを追加」と同じ枠）。id が無ければ新しく足す */
  async saveExtraNote(date: string, id: string | null, text: string) {
    await editEntry(date, (e) => {
      const hit = id ? e.extraNotes!.find((n) => n.id === id) : null;
      if (hit) hit.text = text;
      else e.extraNotes!.push({ id: newNoteId(), text, createdAt: Date.now() });
    });
  },
  /** 追加メモを消す。きろくカレンダー本体と同じく、そのメモに付けた写真・動画も一緒に消す */
  async deleteExtraNote(date: string, id: string) {
    const db = await ensure();
    let left = 0;
    if (db.objectStoreNames.contains("media")) {
      const tx = db.transaction("media", "readwrite");
      const store = tx.objectStore("media");
      const list = store.indexNames.contains("date") ? await req<{ id: number; noteId?: string | null }[]>(store.index("date").getAll(date)) : [];
      for (const m of list) { if (m.noteId === id) store.delete(m.id); else left++; }
      await new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
    }
    await editEntry(date, (e) => { e.extraNotes = e.extraNotes!.filter((n) => n.id !== id); e.hasMedia = left > 0; });
  },
  /** 以前の日記の「記録」を、決まったIDの追加メモとして入れる（同じIDがあれば入れない） */
  async importNotes(items: { date: string; id: string; text: string; createdAt: number }[]) {
    const byDate = new Map<string, typeof items>();
    for (const it of items) byDate.set(it.date, [...(byDate.get(it.date) ?? []), it]);
    for (const [date, list] of byDate) {
      await editEntry(date, (e) => {
        for (const it of list) if (!e.extraNotes!.some((n) => n.id === it.id)) e.extraNotes!.push({ id: it.id, text: it.text, createdAt: it.createdAt });
      });
    }
  },
  async jobs(): Promise<Job[]> {
    return getAll<Job>("jobs");
  },
  /** 勤務を1件記録する。時給制は開始・終了・休憩から時間と給与を本体と同じ式で計算する */
  async addShift(date: string, job: Job, start?: string, end?: string, breakMin = 0) {
    const shift: Shift = job.payType === "monthly"
      ? { jobId: job.id, jobName: job.name, color: job.color, payType: "monthly", monthlySalary: job.monthlySalary ?? 0, hours: 0, pay: 0 }
      : (() => {
          const hours = computeShiftHours(start!, end!, breakMin);
          return { jobId: job.id, jobName: job.name, hourlyWage: job.hourlyWage ?? 0, color: job.color, payType: "hourly", start, end, breakMin, hours, pay: hours * (job.hourlyWage ?? 0) } as Shift;
        })();
    await editEntry(date, (e) => { e.shifts!.push(shift); });
  },
  async deleteShift(date: string, index: number) {
    await editEntry(date, (e) => { e.shifts!.splice(index, 1); });
  },
  /** 月の勤務一覧（日付順） */
  async monthShifts(month: string) {
    const list = await getAll<Entry>("entries", IDBKeyRange.bound(month + "-01", month + "-31"));
    return list.filter((e) => e.shifts?.length).map((e) => ({ date: e.date, shifts: e.shifts! }));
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
