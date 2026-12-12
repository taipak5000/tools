import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
CalendarDays,
PiggyBank,
Users,
Bookmark,
Timer,
ShoppingCart,
FolderOpen,
BookOpen,
Briefcase,
ChevronDown,
Clock3,
ListChecks,
MessagesSquare,
Pencil,
Plane,
Sparkles,
Wallet,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { MedChecks, useKirokuDay } from "./Kiroku";
import { PeopleSection } from "./People";
import { TimerCard } from "./Timer";
import {
RoomScene,
SCENE_OPTIONS,
sceneForHour,
sceneLabel,
type SceneId,
} from "./Room";
import { BIRD_VARIANTS, type BirdVariant } from "./Character";
import {
Avatar,
ErrorNote,
FIELDS,
PrimaryButton,
Sheet,
addDays,
formatJPDate,
inputCls,
labelCls,
pad,
todayStr,
} from "./lib";

type Settings = ApiResponse<typeof api, "getSettings">;
export type NoteKind = "list" | "review" | "travel" | "attendance";

// Short one-liners per scene from the cockatiel mascot, rotated on
// each app open. The user's own greeting (settings) is always part of
// the pool as well.
const SPEECH_LINES: Record<string, string[]> = {
  morning: [
    "おはよう♪　あさのうた、きいてくれた？",
    "ぴー♪　今日もいい日になりそう。",
    "朝だよ。ごはんのあとで、少しうたおうかな。",
  ],
  desk: [
    "なになに、がんばってるの？　そばで見てるよ。",
    "かたかた…その音、ちょっと気になるなあ。",
    "休憩したら、いっしょにのんびりしようね。",
  ],
  homeDay: [
    "おかえり。今日もおつかれさま。",
    "ねえねえ、今日はどんな一日だった？",
    "おうちでのんびり。そばにいるよ。",
  ],
  homeEvening: [
    "夕ごはんのあと、のんびりする時間だね。",
    "今日も一日おつかれさま。あかりがあたたかいね。",
    "羽づくろいの時間。ふわふわになったよ。",
  ],
  night: [
    "もうおやすみの時間。今日もよくがんばったね。",
    "おやすみなさい。また明日ね♪",
    "静かな夜だね。いい夢が見られますように。",
  ],
};

export function HomeView({
  settings,
  goSns,
  goDiary,
  goBudget,
  goNote,
  openTool,
}: {
  openTool: (id: string) => void;
  settings: Settings;
  goSns: () => void;
  goDiary: (date: string) => void;
  goBudget: () => void;
  goNote: (kind: NoteKind) => void;
}) {
  const today = todayStr();
  const accent = settings.colorHome;
  const queryClient = useQueryClient();
  // Tapping the bird in the banner cycles her colour variant.
  const cycleVariant = useMutation({
    mutationFn: async () => {
      const order = BIRD_VARIANTS.map((v) => v.id);
      const idx = order.indexOf(settings.birdColor);
      const next: BirdVariant =
        order[(idx + 1) % order.length] ?? "normal";
      return api.updateSettings({ birdColor: next });
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["settings"] }),
  });
  const [now, setNow] = useState(() => new Date());
  const [editing, setEditing] = useState(false);
  const [sceneOverride, setSceneOverride] = useState<SceneId | null>(null);
  const [sceneMenuOpen, setSceneMenuOpen] = useState(false);
  // Her one-liner re-rolls each time the scene (or the app open) changes.
  const [lineSeed, setLineSeed] = useState(() => Math.random());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const dayQ = useQuery({
    queryKey: ["homeDay", today],
    queryFn: () => api.getHomeDay({ date: today }),
  });
  const upcomingQ = useQuery({
    queryKey: ["schedules", today, addDays(today, 30)],
    queryFn: () =>
      api.listSchedules({ from: today, to: addDays(today, 30) }),
  });

  const day = dayQ.data;
  const upcoming = upcomingQ.data?.schedules ?? [];
  const todays = upcoming.filter((s) => s.date === today);
  const firstToday = todays[0];

  const hour = now.getHours();
  const scene: SceneId = sceneOverride ?? sceneForHour(hour);

  // One-liners rotate on each open; the pool follows what she is doing.
  const speechKey =
    scene === "home" ? (hour >= 17 ? "homeEvening" : "homeDay") : scene;
  useEffect(() => {
    setLineSeed(Math.random());
  }, [speechKey]);
  const linePool = [
    settings.greeting,
    ...(SPEECH_LINES[speechKey] ?? []),
  ].filter((l, i, arr) => l.trim().length > 0 && arr.indexOf(l) === i);
  const rotatingLine =
    linePool[Math.floor(lineSeed * linePool.length) % linePool.length] ??
    settings.greeting;
  const speech = firstToday
    ? `今日は『${firstToday.title}』があるよ。忘れずにね。いってらっしゃい♪`
    : rotatingLine;

  const shown = upcoming.slice(0, 5);
  const restCount = upcoming.length - shown.length;

  const ampm = now.getHours() >= 12 ? "PM" : "AM";
  const h12 = now.getHours() % 12 === 0 ? 12 : now.getHours() % 12;
  const timeStr = `${h12}:${pad(now.getMinutes())}`;

  const dayLabel = (date: string) => {
    if (date === today) return "今日";
    if (date === addDays(today, 1)) return "明日";
    return formatJPDate(date);
  };

  return (
    <div className="space-y-4">
      {/* living-snapshot banner: flat pixel scene, character up close */}
      <section className="-mx-4 relative" aria-label="いまの様子">
        <RoomScene
          charName={settings.charName}
          scene={scene}
          hour={hour}
          variant={settings.birdColor}
          onBirdTap={() => cycleVariant.mutate()}
        />
        {/* scene switcher pill */}
        <div className="absolute left-3 top-3 z-20">
          <button
            type="button"
            aria-label="シーンを切り替える"
            aria-expanded={sceneMenuOpen}
            onClick={() => setSceneMenuOpen((v) => !v)}
            className="flex items-center gap-1 rounded-full bg-black/70 text-white text-xs font-bold pl-3 pr-2 py-1.5 backdrop-blur-sm"
          >
            {sceneLabel(scene)}
            <ChevronDown size={14} aria-hidden />
          </button>
          {sceneMenuOpen && (
            <div className="mt-1.5 w-44 hub-card p-1.5">
              <button
                type="button"
                onClick={() => {
                  setSceneOverride(null);
                  setSceneMenuOpen(false);
                }}
                className="w-full text-left px-3 py-2 rounded-xl text-sm font-bold text-[var(--text-strong)] active:bg-[var(--surface-soft)]"
              >
                自動（時間で切替）
                {sceneOverride === null && (
                  <span className="float-right" style={{ color: accent }}>
                    ●
                  </span>
                )}
              </button>
              {SCENE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSceneOverride(opt.id);
                    setSceneMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-sm font-bold text-[var(--text-strong)] active:bg-[var(--surface-soft)]"
                >
                  {opt.label}
                  {sceneOverride === opt.id && (
                    <span className="float-right" style={{ color: accent }}>
                      ●
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
        {sceneMenuOpen && (
          <button
            type="button"
            aria-label="シーン選択を閉じる"
            className="absolute inset-0 z-10 cursor-default"
            onClick={() => setSceneMenuOpen(false)}
          />
        )}
        {/* date / time, top-right */}
        <p className="absolute right-3 top-3 z-0 font-pixel text-sm text-white text-right leading-tight [text-shadow:0_1px_4px_rgba(20,30,50,0.55)]">
          {formatJPDate(today)}
          <br />
          {ampm} {timeStr}
        </p>
        {/* name plate, bottom-left */}
        <p className="absolute left-3 bottom-3 rounded-full bg-black/55 text-white text-xs font-bold px-3 py-1 backdrop-blur-sm">
          {settings.charName}
          <span className="ml-2 font-medium text-white/80">
            {settings.charStatus}
          </span>
        </p>
      </section>

      {/* speech */}
      <section className="hub-card p-4">
        <p className="text-xs font-bold mb-1" style={{ color: accent }}>
          {settings.charName}
        </p>
        <p className="text-sm leading-relaxed text-[var(--text-strong)]">
          {speech}
        </p>
      </section>

      {/* header card */}
      <section className="hub-card p-4">
        <div className="flex items-center gap-3">
          <Avatar name={settings.charName} size={54} variant={settings.birdColor} />
          <div className="min-w-0 flex-1">
            <p className="font-bold text-[var(--text-strong)] truncate">
              {settings.charName}
              <span className="ml-2 text-xs font-medium text-[var(--dim)]">
                ≡ {settings.charStatus}
              </span>
            </p>
            <p className="font-dot text-sm mt-0.5" style={{ color: accent }}>
              {formatJPDate(today)} {h12}:{pad(now.getMinutes())} {ampm}
            </p>
          </div>
          <Sparkles size={20} style={{ color: accent }} aria-hidden />
        </div>

        {/* info table */}
        <div className="mt-4 space-y-2">
          {[
            { label: "今日の天気", value: day?.weather || "—" },
            { label: `${settings.charName}の様子`, value: day?.outfit || "—" },
            {
              label: "ガチャ券",
              value: `${day?.tickets ?? 0}枚`,
            },
            {
              label: "今日の歩数",
              value: `${(day?.steps ?? 0).toLocaleString("ja-JP")}歩`,
            },
          ].map((row) => (
            <div key={row.label} className="flex items-center gap-2">
              <span className="shrink-0 min-w-24 max-w-40 truncate px-2 text-center text-xs font-bold text-[var(--dim)] bg-[var(--pill)] rounded-full py-1.5">
                {row.label}
              </span>
              <span className="text-sm font-medium text-[var(--text-strong)] truncate">
                {row.value}
              </span>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="mt-3 inline-flex items-center gap-1 text-xs font-bold rounded-full px-3 py-1.5 text-white"
          style={{ background: accent }}
        >
          <Pencil size={13} /> 今日の情報を編集
        </button>
      </section>

      <TimerCard accent={accent} openTool={openTool} />
      <TodayMeds date={today} accent={accent} />

      {/* upcoming schedules */}
      <section>
        <h2 className="font-dot text-base mb-2 px-1" style={{ color: accent }}>
          近日の予定
        </h2>
        <div className="hub-card p-4 space-y-2.5">
          {upcomingQ.isPending ? (
            <p className="text-sm text-[var(--dim)]">読み込み中…</p>
          ) : shown.length === 0 ? (
            <p className="text-sm text-[var(--dim)]">
              近日の予定はまだありません。
            </p>
          ) : (
            <>
              {shown.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => goDiary(s.date)}
                  className="w-full flex items-baseline gap-2 text-left"
                >
                  <span
                    className="shrink-0 text-[11px] font-bold text-white rounded-full px-2 py-0.5"
                    style={{ background: accent }}
                  >
                    {dayLabel(s.date)}
                  </span>
                  {s.time && (
                    <span className="font-dot text-xs text-[var(--dim)] shrink-0">
                      {s.time}
                    </span>
                  )}
                  <span className="text-sm font-medium text-[var(--text-strong)] truncate">
                    {s.title}
                  </span>
                </button>
              ))}
              {restCount > 0 && (
                <p className="text-xs text-[var(--dim)]">ほか{restCount}件</p>
              )}
            </>
          )}
        </div>
      </section>

      <PeopleSection accent={accent} openTool={openTool} />

      {/* outing grid */}
      <section>
        <h2 className="font-dot text-base mb-2 px-1" style={{ color: accent }}>
          おでかけ
        </h2>
        <div className="grid grid-cols-2 gap-3">
          {[
            {
              icon: MessagesSquare,
              title: settings.snsName,
              sub: "投稿やブックマークへ",
              onClick: goSns,
            },
            {
              icon: Wallet,
              title: "家計簿",
              sub: "お金の記録へ",
              onClick: goBudget,
            },
            {
              icon: BookOpen,
              title: "日記",
              sub: "やったことの記録へ",
              onClick: () => goDiary(today),
            },
            {
              icon: ListChecks,
              title: "リスト",
              sub: "マイリストや買い物リストへ",
              onClick: () => goNote("list"),
            },
            {
              icon: Sparkles,
              title: "作品感想ノート",
              sub: "作品の感想を書くノートへ",
              onClick: () => goNote("review"),
            },
            {
              icon: Plane,
              title: "旅行メモ",
              sub: "旅のしおりや予定へ",
              onClick: () => goNote("travel"),
            },
            {
              icon: Clock3,
              title: "勤怠",
              sub: "出勤・退勤の打刻へ",
              onClick: () => goNote("attendance"),
            },
            { icon: CalendarDays, title: "きろくカレンダー", sub: "服薬・メモ・シフト", onClick: () => openTool("kiroku-calendar") },
            { icon: PiggyBank, title: "お小遣い帳", sub: "財布ごとの出し入れ", onClick: () => openTool("okozukai") },
            { icon: Users, title: "名簿", sub: "人物の整理", onClick: () => openTool("meibo") },
            { icon: Bookmark, title: "サイトメモ", sub: "サイトとメモ", onClick: () => openTool("sitememo") },
            { icon: Timer, title: "配布タイマー", sub: "時刻のお知らせ", onClick: () => openTool("teiki-oshirase") },
            { icon: ShoppingCart, title: "おとくチェック", sub: "単価の比較", onClick: () => openTool("otoku-checker") },
            { icon: FolderOpen, title: "ファイル変換", sub: "PDF結合・画像変換", onClick: () => openTool("files") },
            {
              icon: Briefcase,
              title: "設定",
              sub: "色やマスコットの変更へ",
              onClick: undefined,
            },
          ]
            .filter((b) => b.onClick)
            .map((b) => (
              <button
                key={b.title}
                type="button"
                onClick={b.onClick}
                className="hub-card p-3.5 flex items-start gap-2.5 text-left active:scale-[0.98] transition-transform"
              >
                <span
                  className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-white"
                  style={{ background: accent }}
                >
                  <b.icon size={18} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-[var(--text-strong)] truncate">
                    {b.title}
                  </span>
                  <span className="block text-[11px] text-[var(--dim)] leading-snug">
                    {b.sub}
                  </span>
                </span>
              </button>
            ))}
        </div>
      </section>

      {editing && day && (
        <HomeDayEditor
          date={today}
          initial={day}
          accent={accent}
          charName={settings.charName}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}

function HomeDayEditor({
  date,
  initial,
  accent,
  charName,
  onClose,
}: {
  date: string;
  initial: { weather: string; outfit: string; tickets: number; steps: number };
  accent: string;
  charName: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [weather, setWeather] = useState(initial.weather);
  const [outfit, setOutfit] = useState(initial.outfit);
  const [tickets, setTickets] = useState(String(initial.tickets));
  const [steps, setSteps] = useState(String(initial.steps));
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () =>
      api.saveHomeDay({
        date,
        weather: weather.trim(),
        outfit: outfit.trim(),
        tickets: Math.max(0, Math.floor(Number(tickets) || 0)),
        steps: Math.max(0, Math.floor(Number(steps) || 0)),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["homeDay", date] });
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "保存できませんでした"),
  });

  return (
    <Sheet title="今日の情報" onClose={onClose}>
      <label className={labelCls} htmlFor="hd-weather">
        今日の天気
      </label>
      <input
        id="hd-weather"
        className={inputCls}
        {...FIELDS.saveHomeDay.weather}
        value={weather}
        onChange={(e) => setWeather(e.target.value)}
        placeholder="例：雨 13℃ / 12℃"
      />
      <label className={labelCls} htmlFor="hd-outfit">
        {charName}の様子
      </label>
      <input
        id="hd-outfit"
        className={inputCls}
        {...FIELDS.saveHomeDay.outfit}
        value={outfit}
        onChange={(e) => setOutfit(e.target.value)}
        placeholder="例：ごきげん／ねむい／ぴーぴー鳴いてる"
      />
      <label className={labelCls} htmlFor="hd-tickets">
        ガチャ券（枚）
      </label>
      <input
        id="hd-tickets"
        className={inputCls}
        {...FIELDS.saveHomeDay.tickets}
        value={tickets}
        onChange={(e) => setTickets(e.target.value)}
        inputMode="numeric"
      />
      <label className={labelCls} htmlFor="hd-steps">
        今日の歩数
      </label>
      <input
        id="hd-steps"
        className={inputCls}
        {...FIELDS.saveHomeDay.steps}
        value={steps}
        onChange={(e) => setSteps(e.target.value)}
        inputMode="numeric"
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
  );
}

// きろくカレンダーに薬が登録されているときだけ、今日の服薬チェックを出す
function TodayMeds({ date, accent }: { date: string; accent: string }) {
  const q = useKirokuDay(date);
  if (!q.data || q.data.meds.length === 0) return null;
  return (
    <section>
      <h2 className="font-dot text-base mb-2 px-1" style={{ color: accent }}>
        今日のお薬
      </h2>
      <div className="hub-card p-4">
        <MedChecks date={date} compact />
      </div>
    </section>
  );
}
