import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
BookOpen,
Briefcase,
ChevronRight,
ListChecks,
Plane,
Sparkles,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import {
BIRD_VARIANTS,
CockatielAvatarSVG,
type BirdVariant,
} from "./Character";
import {
Avatar,
ErrorNote,
FIELDS,
inputCls,
labelCls,
} from "./lib";
import type { NoteKind } from "./Home";

type Settings = ApiResponse<typeof api, "getSettings">;

// 先頭の "" は「きろくカレンダーで選んだ色に合わせる」
const COLOR_PRESETS = [
  "", "#2f7a6f", "#3568b0", "#6b5ca5", "#b8567e",
  "#a8623c", "#2e6b3e", "#4a5568", "#8a7a1f",
];

export function MoreView({
  settings,
  goNote,
}: {
  settings: Settings;
  goNote: (kind: NoteKind) => void;
}) {
  const queryClient = useQueryClient();
  const [charName, setCharName] = useState(settings.charName);
  const [charStatus, setCharStatus] = useState(settings.charStatus);
  const [greeting, setGreeting] = useState(settings.greeting);
  const [snsName, setSnsName] = useState(settings.snsName);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["settings"] });

  const save = useMutation({
    mutationFn: () =>
      api.updateSettings({
        charName: charName.trim() || settings.charName,
        charStatus: charStatus.trim(),
        greeting: greeting.trim(),
        snsName: snsName.trim() || settings.snsName,
      }),
    onSuccess: () => {
      invalidate();
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
    onError: (e) =>
      setError(e instanceof Error ? e.message : "保存できませんでした"),
  });

  const variantMut = useMutation({
    mutationFn: (birdColor: BirdVariant) =>
      api.updateSettings({ birdColor }),
    onSuccess: invalidate,
    onError: (e) =>
      setError(e instanceof Error ? e.message : "保存できませんでした"),
  });

  const colorMut = useMutation({
    mutationFn: (args: {
      colorHome?: string;
      colorSns?: string;
      colorDiary?: string;
      colorBudget?: string;
    }) => api.updateSettings(args),
    onSuccess: invalidate,
    onError: (e) =>
      setError(e instanceof Error ? e.message : "保存できませんでした"),
  });

  const colorRows: {
    label: string;
    key: "colorHome" | "colorSns" | "colorDiary" | "colorBudget";
    value: string;
  }[] = [
    { label: "ホーム", key: "colorHome", value: settings.colorHome },
    { label: "SNS", key: "colorSns", value: settings.colorSns },
    { label: "日記", key: "colorDiary", value: settings.colorDiary },
    { label: "家計簿", key: "colorBudget", value: settings.colorBudget },
  ];

  const setColor = (
    key: "colorHome" | "colorSns" | "colorDiary" | "colorBudget",
    value: string,
  ) => {
    if (key === "colorHome") colorMut.mutate({ colorHome: value });
    else if (key === "colorSns") colorMut.mutate({ colorSns: value });
    else if (key === "colorDiary") colorMut.mutate({ colorDiary: value });
    else colorMut.mutate({ colorBudget: value });
  };

  return (
    <div className="space-y-4">
      {/* mascot */}
      <section className="hub-card p-4">
        <h2 className="text-sm font-bold text-[var(--text-strong)] mb-3">
          マスコット
        </h2>
        <div className="flex items-center gap-3 mb-1">
          <Avatar name={settings.charName} size={64} variant={settings.birdColor} />
          <p className="text-xs text-[var(--dim)] leading-relaxed">
            オカメインコの{settings.charName}が、
            <br />
            ホームで見守ってくれます。
          </p>
        </div>

        <p className="block text-xs font-bold text-[var(--dim)] mb-1 mt-3">
          羽の色
        </p>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="羽の色">
          {BIRD_VARIANTS.map((v) => {
            const selected = settings.birdColor === v.id;
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={selected}
                aria-label={`羽の色を${v.label}にする`}
                disabled={variantMut.isPending}
                onClick={() => variantMut.mutate(v.id)}
                className="flex flex-col items-center gap-1 rounded-2xl border bg-[var(--surface-soft)] px-2 py-2.5 disabled:opacity-50"
                style={{
                  borderColor: selected ? "var(--text-strong)" : "var(--border)",
                  outline: selected ? "2px solid var(--text-strong)" : "none",
                  outlineOffset: 1,
                }}
              >
                <span className="rounded-full overflow-hidden ring-1 ring-[var(--border)]">
                  <CockatielAvatarSVG size={44} variant={v.id} />
                </span>
                <span className="text-[11px] font-bold text-[var(--text-strong)] leading-tight text-center">
                  {v.label}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-[var(--dim)] mt-1.5">
          ホームの{settings.charName}をタップしても色が切り替わります。
        </p>

        <label className={labelCls} htmlFor="set-charname">
          マスコットの名前
        </label>
        <input
          id="set-charname"
          className={inputCls}
          {...FIELDS.updateSettings.charName}
          value={charName}
          onChange={(e) => setCharName(e.target.value)}
        />
        <label className={labelCls} htmlFor="set-status">
          ステータス（一言）
        </label>
        <input
          id="set-status"
          className={inputCls}
          {...FIELDS.updateSettings.charStatus}
          value={charStatus}
          onChange={(e) => setCharStatus(e.target.value)}
          placeholder="例：ごきげんだよ"
        />
        <label className={labelCls} htmlFor="set-greeting">
          あいさつ（予定がない日のひとこと）
        </label>
        <textarea
          id="set-greeting"
          className={`${inputCls} min-h-20`}
          {...FIELDS.updateSettings.greeting}
          value={greeting}
          onChange={(e) => setGreeting(e.target.value)}
        />
        <label className={labelCls} htmlFor="set-snsname">
          SNSの名前
        </label>
        <input
          id="set-snsname"
          className={inputCls}
          {...FIELDS.updateSettings.snsName}
          value={snsName}
          onChange={(e) => setSnsName(e.target.value)}
        />
        <ErrorNote message={error} />
        {saved && (
          <p className="text-xs text-[var(--dim)] mt-2">保存しました。</p>
        )}
        <button
          type="button"
          disabled={save.isPending}
          onClick={() => save.mutate()}
          className="w-full rounded-full py-2.5 text-sm font-bold text-white bg-[var(--text-strong)] disabled:opacity-50 mt-4"
        >
          保存する
        </button>
      </section>

      {/* per-section colours */}
      <section className="hub-card p-4">
        <h2 className="text-sm font-bold text-[var(--text-strong)] mb-1">
          テーマカラー
        </h2>
        <p className="text-[11px] text-[var(--dim)] mb-3">
          ふだんはきろくカレンダーの設定で選んだ色になります。画面ごとに変えることもできます。
        </p>
        <div className="space-y-4">
          {colorRows.map((row) => (
            <div key={row.key}>
              <p className="text-xs font-bold text-[var(--dim)] mb-1.5">
                {row.label}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={c ? `${row.label}の色を${c}にする` : `${row.label}の色をきろくカレンダーと同じにする`}
                    title={c ? undefined : "きろくカレンダーと同じ"}
                    onClick={() => setColor(row.key, c)}
                    className="w-9 h-9 rounded-full shrink-0 text-[10px] font-bold text-white"
                    style={{
                      background: c || "var(--accent)",
                      outline:
                        (c ? row.value === c : row.value === "var(--accent)")
                          ? "3px solid var(--text-strong)"
                          : "1px solid var(--border)",
                      outlineOffset: 2,
                    }}
                  >
                    {c ? null : "共通"}
                  </button>
                ))}
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--dim)]">
                  <input
                    type="color"
                    aria-label={`${row.label}の色を自由に選ぶ`}
                    value={row.value.startsWith("#") ? row.value : "#007aff"}
                    onChange={(e) => setColor(row.key, e.target.value)}
                    className="w-9 h-9 rounded-full overflow-hidden cursor-pointer bg-transparent"
                  />
                  自由に選ぶ
                </label>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* note pages */}
      <section className="hub-card p-2">
        {(
          [
            { kind: "list" as NoteKind, icon: ListChecks, title: "リスト", sub: "マイリストや買い物リスト" },
            { kind: "review" as NoteKind, icon: Sparkles, title: "作品感想ノート", sub: "作品の感想を書くノート" },
            { kind: "travel" as NoteKind, icon: Plane, title: "旅行メモ", sub: "旅のしおりや予定" },
            { kind: "attendance" as NoteKind, icon: Briefcase, title: "勤怠", sub: "出勤・退勤の打刻（きろくカレンダーのお仕事に入ります）" },
          ]
        ).map((item) => (
          <button
            key={item.kind}
            type="button"
            onClick={() => goNote(item.kind)}
            className="w-full flex items-center gap-3 px-3 py-3 text-left rounded-2xl active:bg-[var(--surface-soft)]"
          >
            <span className="w-9 h-9 rounded-xl bg-[var(--pill)] flex items-center justify-center text-[var(--dim)] shrink-0">
              <item.icon size={17} />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-bold text-[var(--text-strong)]">
                {item.title}
              </span>
              <span className="block text-[11px] text-[var(--dim)]">{item.sub}</span>
            </span>
            <ChevronRight size={16} className="text-[var(--dim)] shrink-0" />
          </button>
        ))}
        <div className="flex items-center gap-3 px-3 py-3 text-[var(--dim)]">
          <span className="w-9 h-9 rounded-xl bg-[var(--pill)] flex items-center justify-center shrink-0">
            <BookOpen size={17} />
          </span>
          <span className="text-[11px] leading-relaxed">
            ホーム・SNS・日記・家計簿は下のタブから開けます。
          </span>
        </div>
      </section>
    </div>
  );
}
