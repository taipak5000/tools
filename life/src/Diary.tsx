import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ChevronLeft,
ChevronRight,
Pencil,
Plus,
Trash2,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { KirokuTab } from "./Kiroku";
import {
ErrorNote,
FIELDS,
PrimaryButton,
Sheet,
addDays,
formatJPDate,
inputCls,
labelCls,
todayStr,
} from "./lib";

type Settings = ApiResponse<typeof api, "getSettings">;
type DayData = ApiResponse<typeof api, "getDay">;
type ScheduleItem = DayData["schedules"][number];
type RecordItem = DayData["records"][number];

type DiaryTab = "records" | "kiroku" | "journal" | "schedule" | "health" | "list";

const MOODS = ["とてもよい", "よい", "ふつう", "つかれた", "わるい"];

export function DiaryView({
  settings,
  date,
  setDate,
  openTool,
}: {
  settings: Settings;
  date: string;
  setDate: (d: string) => void;
  openTool: (id: string) => void;
}) {
  const accent = settings.colorDiary;
  const [tab, setTab] = useState<DiaryTab>("records");

  const dayQ = useQuery({
    queryKey: ["day", date],
    queryFn: () => api.getDay({ date }),
  });
  const day = dayQ.data;

  const tabs: { key: DiaryTab; label: string }[] = [
    { key: "records", label: "記録" },
    { key: "kiroku", label: "お薬・メモ" },
    { key: "journal", label: "ジャーナル" },
    { key: "schedule", label: "予定" },
    { key: "health", label: "健康" },
    { key: "list", label: "日記一覧" },
  ];

  return (
    <div>
      {/* day header */}
      <section className="hub-card p-4 mb-4 relative overflow-hidden">
        <div
          className="absolute inset-x-0 top-0 h-1"
          style={{ background: accent }}
          aria-hidden
        />
        <div className="flex items-center justify-between">
          <button
            type="button"
            aria-label="前の日"
            onClick={() => setDate(addDays(date, -1))}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-[var(--pill)] text-[var(--dim)]"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="text-center">
            <p className="font-mincho text-lg font-bold text-[var(--text-strong)]">
              {formatJPDate(date)}
            </p>
            <p className="text-xs text-[var(--dim)] mt-0.5">
              {day?.diary?.weather ? day.diary.weather : "天気は未記入"}
              {date === todayStr() && " ・ 今日"}
            </p>
          </div>
          <button
            type="button"
            aria-label="次の日"
            onClick={() => setDate(addDays(date, 1))}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-[var(--pill)] text-[var(--dim)]"
          >
            <ChevronRight size={18} />
          </button>
        </div>
        {day && <WeatherEditor day={day} date={date} accent={accent} />}
      </section>

      <div
        className="flex rounded-full bg-[var(--surface)] border border-[var(--border)] p-1 mb-4 overflow-x-auto"
        role="tablist"
        aria-label="日記タブ"
      >
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className="flex-1 whitespace-nowrap rounded-full py-1.5 px-2 text-xs font-bold transition-colors"
            style={
              tab === t.key
                ? { background: accent, color: "#fff" }
                : { color: "var(--dim)" }
            }
          >
            {t.label}
            {t.key === "schedule" && day ? ` (${day.schedules.length})` : ""}
            {t.key === "records" && day ? ` (${day.records.length})` : ""}
          </button>
        ))}
      </div>

      {dayQ.isPending && (
        <p className="text-sm text-[var(--dim)] text-center py-6">読み込み中…</p>
      )}
      {day && tab === "records" && (
        <RecordsTab day={day} date={date} accent={accent} />
      )}
      {day && tab === "journal" && (
        <JournalTab day={day} date={date} accent={accent} />
      )}
      {tab === "kiroku" && (
        <KirokuTab date={date} accent={accent} openTool={openTool} />
      )}
      {day && tab === "schedule" && (
        <ScheduleTab day={day} date={date} accent={accent} setDate={setDate} />
      )}
      {tab === "health" && (
        <HealthTab date={date} day={day} accent={accent} />
      )}
      {tab === "list" && (
        <DiaryList
          accent={accent}
          onOpen={(d) => {
            setDate(d);
            setTab("journal");
          }}
        />
      )}
    </div>
  );
}

function WeatherEditor({
  day,
  date,
  accent,
}: {
  day: DayData;
  date: string;
  accent: string;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [weather, setWeather] = useState("");
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () =>
      api.saveDiary({
        date,
        mood: day.diary?.mood ?? "ふつう",
        body: day.diary?.body ?? "",
        weather: weather.trim(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["day", date] });
      setOpen(false);
    },
    onError: (e) =>
      setError(e instanceof Error ? e.message : "保存できませんでした"),
  });

  return (
    <>
      <div className="text-center mt-2">
        <button
          type="button"
          onClick={() => {
            setWeather(day.diary?.weather ?? "");
            setOpen(true);
          }}
          className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold text-white"
          style={{ background: accent }}
        >
          <Pencil size={11} /> 天気を編集
        </button>
      </div>
      {open && (
        <Sheet title="天気を編集" onClose={() => setOpen(false)}>
          <label className={labelCls} htmlFor="day-weather">
            天気
          </label>
          <input
            id="day-weather"
            className={inputCls}
            {...FIELDS.saveDiary.weather}
            value={weather}
            onChange={(e) => setWeather(e.target.value)}
            placeholder="例：曇り時々雨 15°/12°"
          />
          <ErrorNote message={error} />
          <PrimaryButton
            color={accent}
            disabled={save.isPending}
            onClick={() => save.mutate()}
          >
            保存する
          </PrimaryButton>
        </Sheet>
      )}
    </>
  );
}

// ---------- records ----------

function RecordsTab({
  day,
  date,
  accent,
}: {
  day: DayData;
  date: string;
  accent: string;
}) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<RecordItem | null>(null);

  const del = useMutation({
    mutationFn: (id: number) => api.deleteRecord({ id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["day", date] }),
    onError: () => {},
  });

  return (
    <section className="hub-card p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-mincho font-bold text-[var(--text-strong)]">
          記録 {day.records.length}件
        </h2>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold text-white"
          style={{ background: accent }}
        >
          <Plus size={13} /> 記録する
        </button>
      </div>
      {day.records.length === 0 ? (
        <p className="text-sm text-[var(--dim)]">
          この日の記録はまだありません。
        </p>
      ) : (
        <ol className="relative border-l-2 ml-2 space-y-4" style={{ borderColor: accent }}>
          {day.records.map((r) => (
            <li key={r.id} className="relative pl-5">
              <span
                className="absolute -left-[7px] top-1.5 w-3 h-3 rounded-full border-2 border-white"
                style={{ background: accent }}
                aria-hidden
              />
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  {r.timeLabel && (
                    <p className="font-dot text-xs text-[var(--dim)]">{r.timeLabel}</p>
                  )}
                  <p className="text-sm font-medium text-[var(--text-strong)] break-words">
                    {r.text}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="記録を編集"
                  onClick={() => setEditing(r)}
                  className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--dim)] shrink-0"
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  aria-label="記録を削除"
                  onClick={() => del.mutate(r.id)}
                  className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--dim)] shrink-0"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      {adding && (
        <RecordForm date={date} accent={accent} onClose={() => setAdding(false)} />
      )}
      {editing && (
        <RecordForm
          date={date}
          accent={accent}
          initial={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}

function RecordForm({
  date,
  accent,
  initial,
  onClose,
}: {
  date: string;
  accent: string;
  initial?: RecordItem;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [timeLabel, setTimeLabel] = useState(initial?.timeLabel ?? "");
  const [text, setText] = useState(initial?.text ?? "");
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async () =>
      initial
        ? await api.updateRecord({
            id: initial.id,
            timeLabel: timeLabel.trim(),
            text: text.trim(),
          })
        : await api.addRecord({
            date,
            timeLabel: timeLabel.trim(),
            text: text.trim(),
          }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["day", date] });
      onClose();
    },
    onError: (e) =>
      setError(e instanceof Error ? e.message : "保存できませんでした"),
  });

  return (
    <Sheet title={initial ? "記録を編集" : "記録を追加"} onClose={onClose}>
      <label className={labelCls} htmlFor="rec-time">
        時刻
      </label>
      <input
        id="rec-time"
        className={inputCls}
        {...FIELDS.addRecord.timeLabel} {...FIELDS.updateRecord.timeLabel}
        value={timeLabel}
        onChange={(e) => setTimeLabel(e.target.value)}
        placeholder="07:30 や 09:00-11:00"
      />
      <label className={labelCls} htmlFor="rec-text">
        内容
      </label>
      <input
        id="rec-text"
        className={inputCls}
        {...FIELDS.addRecord.text} {...FIELDS.updateRecord.text}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="例：起床"
      />
      <ErrorNote message={error} />
      <PrimaryButton
        color={accent}
        disabled={save.isPending}
        onClick={() => {
          if (!text.trim()) {
            setError("内容を入力してください");
            return;
          }
          save.mutate();
        }}
      >
        保存する
      </PrimaryButton>
    </Sheet>
  );
}

// ---------- journal ----------

function JournalTab({
  day,
  date,
  accent,
}: {
  day: DayData;
  date: string;
  accent: string;
}) {
  const queryClient = useQueryClient();
  const [mood, setMood] = useState(day.diary?.mood ?? "ふつう");
  const [body, setBody] = useState(day.diary?.body ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const save = useMutation({
    mutationFn: () =>
      api.saveDiary({
        date,
        mood,
        body: body.trim(),
        weather: day.diary?.weather ?? "",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["day", date] });
      queryClient.invalidateQueries({ queryKey: ["diaryDates"] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
    onError: (e) =>
      setError(e instanceof Error ? e.message : "保存できませんでした"),
  });

  return (
    <section className="hub-card p-4">
      <h2 className="font-mincho font-bold text-[var(--text-strong)] mb-3">日記</h2>
      <p className={labelCls}>気分</p>
      <div className="flex flex-wrap gap-1.5">
        {MOODS.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMood(m)}
            aria-pressed={mood === m}
            className="rounded-full px-3.5 py-1.5 text-xs font-bold"
            style={
              mood === m
                ? { background: accent, color: "#fff" }
                : { background: "var(--pill)", color: "var(--dim)" }
            }
          >
            {m}
          </button>
        ))}
      </div>
      <label className={labelCls} htmlFor="journal-body">
        本文
      </label>
      <textarea
        id="journal-body"
        className={`${inputCls} min-h-44 leading-relaxed`}
        {...FIELDS.saveDiary.body}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="今日あったことを書こう"
      />
      <ErrorNote message={error} />
      {saved && <p className="text-xs mt-2" style={{ color: accent }}>保存しました。</p>}
      <PrimaryButton color={accent} disabled={save.isPending} onClick={() => save.mutate()}>
        日記を保存
      </PrimaryButton>
    </section>
  );
}

// ---------- schedule ----------

function ScheduleTab({
  day,
  date,
  accent,
  setDate,
}: {
  day: DayData;
  date: string;
  accent: string;
  setDate: (d: string) => void;
}) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<ScheduleItem | null>(null);

  const del = useMutation({
    mutationFn: (id: number) => api.deleteSchedule({ id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["day", date] });
      queryClient.invalidateQueries({ queryKey: ["schedules"] });
    },
    onError: () => {},
  });

  const upcomingQ = useQuery({
    queryKey: ["schedules", todayStr(), addDays(todayStr(), 14)],
    queryFn: () =>
      api.listSchedules({ from: todayStr(), to: addDays(todayStr(), 14) }),
  });

  return (
    <div className="space-y-4">
      <section className="hub-card p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-mincho font-bold text-[var(--text-strong)]">予定</h2>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold text-white"
            style={{ background: accent }}
          >
            <Plus size={13} /> 予定を追加
          </button>
        </div>
        {day.schedules.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">この日の予定はまだありません。</p>
        ) : (
          <ul className="space-y-2.5">
            {day.schedules.map((s) => (
              <li key={s.id} className="flex items-center gap-2">
                {s.time ? (
                  <span className="font-dot text-xs text-[var(--dim)] w-12 shrink-0">
                    {s.time}
                  </span>
                ) : (
                  <span className="w-12 shrink-0 text-xs text-[var(--dim)]">終日</span>
                )}
                <span className="flex-1 text-sm font-medium text-[var(--text-strong)] break-words">
                  {s.title}
                </span>
                <button
                  type="button"
                  aria-label="予定を編集"
                  onClick={() => setEditing(s)}
                  className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--dim)] shrink-0"
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  aria-label="予定を削除"
                  onClick={() => del.mutate(s.id)}
                  className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--dim)] shrink-0"
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="hub-card p-4">
        <h2 className="font-mincho font-bold text-[var(--text-strong)] mb-3">
          近日の予定
        </h2>
        {(upcomingQ.data?.schedules.length ?? 0) === 0 ? (
          <p className="text-sm text-[var(--dim)]">近日の予定はありません。</p>
        ) : (
          <ul className="space-y-2">
            {upcomingQ.data?.schedules.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setDate(s.date)}
                  className="w-full flex items-baseline gap-2 text-left"
                >
                  <span className="text-[11px] font-bold text-[var(--dim)] shrink-0 w-20">
                    {formatJPDate(s.date)}
                  </span>
                  {s.time && (
                    <span className="font-dot text-xs text-[var(--dim)] shrink-0">
                      {s.time}
                    </span>
                  )}
                  <span className="text-sm text-[var(--text-strong)] truncate">
                    {s.title}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {adding && (
        <ScheduleForm date={date} accent={accent} onClose={() => setAdding(false)} />
      )}
      {editing && (
        <ScheduleForm
          date={date}
          accent={accent}
          initial={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function ScheduleForm({
  date,
  accent,
  initial,
  onClose,
}: {
  date: string;
  accent: string;
  initial?: ScheduleItem;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [schedDate, setSchedDate] = useState(initial?.date ?? date);
  const [time, setTime] = useState(initial?.time ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async () =>
      initial
        ? await api.updateSchedule({
            id: initial.id,
            date: schedDate,
            time: time.trim(),
            title: title.trim(),
          })
        : await api.addSchedule({
            date: schedDate,
            time: time.trim(),
            title: title.trim(),
          }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["day"] });
      queryClient.invalidateQueries({ queryKey: ["schedules"] });
      onClose();
    },
    onError: (e) =>
      setError(e instanceof Error ? e.message : "保存できませんでした"),
  });

  return (
    <Sheet title={initial ? "予定を編集" : "予定を追加"} onClose={onClose}>
      <label className={labelCls} htmlFor="sched-date">
        日付
      </label>
      <input
        id="sched-date"
        type="date"
        className={inputCls}
        value={schedDate}
        onChange={(e) => setSchedDate(e.target.value)}
      />
      <label className={labelCls} htmlFor="sched-time">
        時刻（任意）
      </label>
      <input
        id="sched-time"
        type="time"
        className={inputCls}
        value={time}
        onChange={(e) => setTime(e.target.value)}
      />
      <label className={labelCls} htmlFor="sched-title">
        内容
      </label>
      <input
        id="sched-title"
        className={inputCls}
        {...FIELDS.addSchedule.title} {...FIELDS.updateSchedule.title}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="例：病院"
      />
      <ErrorNote message={error} />
      <PrimaryButton
        color={accent}
        disabled={save.isPending}
        onClick={() => {
          if (!title.trim()) {
            setError("内容を入力してください");
            return;
          }
          save.mutate();
        }}
      >
        保存する
      </PrimaryButton>
    </Sheet>
  );
}

// ---------- health ----------

function HealthTab({
  date,
  day,
  accent,
}: {
  date: string;
  day: DayData | undefined;
  accent: string;
}) {
  const queryClient = useQueryClient();
  const [weight, setWeight] = useState("");
  const [steps, setSteps] = useState("");
  const [syncedSig, setSyncedSig] = useState("");
  const sig = `${date}|${day ? "loaded" : "pending"}`;
  if (day && sig !== syncedSig) {
    setSyncedSig(sig);
    setWeight(day.health?.weight != null ? String(day.health.weight) : "");
    setSteps(day.health?.steps != null ? String(day.health.steps) : "");
  }
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const healthQ = useQuery({
    queryKey: ["health"],
    queryFn: () => api.listHealth({ limit: 30 }),
  });

  const save = useMutation({
    mutationFn: () =>
      api.saveHealth({
        date,
        weight: weight.trim() ? Number(weight) : null,
        steps: steps.trim() ? Math.floor(Number(steps)) : null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["health"] });
      queryClient.invalidateQueries({ queryKey: ["day", date] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
    onError: (e) =>
      setError(e instanceof Error ? e.message : "保存できませんでした"),
  });

  const chartData = useMemo(() => {
    const rows = (healthQ.data?.records ?? [])
      .filter((r) => r.weight != null)
      .slice(0, 14)
      .reverse();
    const weights = rows.map((r) => r.weight as number);
    const min = weights.length ? Math.min(...weights) : 0;
    const max = weights.length ? Math.max(...weights) : 1;
    return rows.map((r) => ({
      date: r.date,
      weight: r.weight as number,
      pct: max === min ? 60 : 25 + ((r.weight as number) - min) / (max - min) * 70,
    }));
  }, [healthQ.data]);

  return (
    <div className="space-y-4">
      <section className="hub-card p-4">
        <h2 className="font-mincho font-bold text-[var(--text-strong)] mb-1">
          {formatJPDate(date)}の健康
        </h2>
        <label className={labelCls} htmlFor="health-weight">
          体重（kg）
        </label>
        <input
          id="health-weight"
          className={inputCls}
          {...FIELDS.saveHealth.weight}
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          inputMode="decimal"
          placeholder="例：52.4"
        />
        <label className={labelCls} htmlFor="health-steps">
          歩数
        </label>
        <input
          id="health-steps"
          className={inputCls}
          {...FIELDS.saveHealth.steps}
          value={steps}
          onChange={(e) => setSteps(e.target.value)}
          inputMode="numeric"
          placeholder="例：8500"
        />
        <ErrorNote message={error} />
        {saved && (
          <p className="text-xs mt-2" style={{ color: accent }}>
            保存しました。
          </p>
        )}
        <PrimaryButton color={accent} disabled={save.isPending} onClick={() => save.mutate()}>
          保存する
        </PrimaryButton>
      </section>

      {chartData.length > 1 && (
        <section className="hub-card p-4">
          <h2 className="font-mincho font-bold text-[var(--text-strong)] mb-3">
            体重のうつりかわり
          </h2>
          <div className="flex items-end gap-1.5 h-28" role="img" aria-label="体重グラフ">
            {chartData.map((d) => (
              <div key={d.date} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                <span className="font-dot text-[10px] text-[var(--dim)]">
                  {d.weight}
                </span>
                <div
                  className="w-full rounded-t-md"
                  style={{ height: `${d.pct}%`, background: accent, opacity: 0.75 }}
                />
                <span className="text-[9px] text-[var(--dim)] truncate">
                  {d.date.slice(5).replace("-", "/")}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="hub-card p-4">
        <h2 className="font-mincho font-bold text-[var(--text-strong)] mb-3">
          最近の記録
        </h2>
        {(healthQ.data?.records.length ?? 0) === 0 ? (
          <p className="text-sm text-[var(--dim)]">健康の記録はまだありません。</p>
        ) : (
          <ul className="space-y-2">
            {healthQ.data?.records.map((r) => (
              <li
                key={r.date}
                className="flex items-baseline gap-3 text-sm border-b border-[var(--border)] pb-2 last:border-0 last:pb-0"
              >
                <span className="font-bold text-[var(--text-strong)] shrink-0">
                  {formatJPDate(r.date)}
                </span>
                <span className="text-[var(--dim)]">
                  {r.weight != null ? `${r.weight} kg` : "体重 —"}
                  {" ・ "}
                  {r.steps != null ? `${r.steps.toLocaleString("ja-JP")}歩` : "歩数 —"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

// ---------- diary list ----------

function DiaryList({
  accent,
  onOpen,
}: {
  accent: string;
  onOpen: (date: string) => void;
}) {
  const listQ = useQuery({
    queryKey: ["diaryDates"],
    queryFn: () => api.listDiaryDates({ limit: 60 }),
  });
  const entries = listQ.data?.entries ?? [];

  if (listQ.isPending) {
    return <p className="text-sm text-[var(--dim)] text-center py-6">読み込み中…</p>;
  }
  if (entries.length === 0) {
    return (
      <div className="hub-card p-6 text-center">
        <p className="text-sm text-[var(--dim)]">
          日記はまだありません。
          <br />
          ジャーナルタブから書いてみよう。
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-2.5">
      {entries.map((e) => (
        <button
          key={e.date}
          type="button"
          onClick={() => onOpen(e.date)}
          className="hub-card w-full p-4 text-left active:scale-[0.99] transition-transform"
        >
          <span className="flex items-baseline gap-2">
            <span className="font-mincho font-bold text-[var(--text-strong)]">
              {formatJPDate(e.date)}
            </span>
            <span
              className="text-[11px] font-bold text-white rounded-full px-2 py-0.5"
              style={{ background: accent }}
            >
              気分：{e.mood}
            </span>
          </span>
          {e.preview && (
            <span className="block mt-1.5 text-sm text-[var(--dim)] truncate">
              {e.preview}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
