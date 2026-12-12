import { useCallback, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
BookOpen,
CalendarDays,
ChevronLeft,
Ellipsis,
Home,
Menu,
MessagesSquare,
LayoutGrid,
Wallet,
} from "lucide-react";
import { api } from "./api";
import { Avatar, todayStr } from "./lib";
import { HomeView, type NoteKind } from "./Home";
import { SnsView } from "./Sns";
import { DiaryView } from "./Diary";
import { BudgetView } from "./Budget";
import { MoreView } from "./More";
import { NOTE_META, NotesView } from "./Notes";
import { AttendanceView } from "./Attendance";
import { anyTimerRunning } from "./Timer";
import { TOOL_ALIAS, ToolFrames, ToolsView, toolById } from "./Tools";
import { OKO_CHANGED } from "./walletStore";

// URL の #/ツール名 で、以前のハブと同じように各ツールを直接開ける
function parseHash(): { tool: string | null; sub: string } {
  const r = location.hash.replace(/^#\/?/, "");
  const head = r.split("/")[0] ?? "";
  if (TOOL_ALIAS[head]) {
    const to = TOOL_ALIAS[head]!;
    history.replaceState(null, "", "#/" + to);
    return { tool: to.split("/")[0]!, sub: to.split("/").slice(1).join("/") };
  }
  if (toolById(head)) return { tool: head, sub: r.split("/").slice(1).join("/") };
  return { tool: null, sub: "" };
}

type Tab = "home" | "sns" | "diary" | "budget" | "tools" | "more";
type View = { kind: "tab"; tab: Tab } | { kind: "note"; note: NoteKind };

export function App() {
  const [view, setView] = useState<View>({ kind: "tab", tab: "home" });
  const [diaryDate, setDiaryDate] = useState<string>(todayStr());
  const [menuOpen, setMenuOpen] = useState(false);
  const queryClient = useQueryClient();
  const [toolRoute, setToolRoute] = useState(parseHash);
  const [ownBar, setOwnBar] = useState<Record<string, boolean>>({});
  const tool = toolRoute.tool;

  useEffect(() => {
    // 以前のお小遣い帳（#/okozukai）は、財布・振替・グラフ・集計ごと家計簿に入ったので家計簿を開く
    const toBudget = () => {
      if (!/^#\/?okozukai(\/|$)/.test(location.hash)) return false;
      history.replaceState(null, "", location.pathname + location.search);
      setToolRoute({ tool: null, sub: "" });
      setView({ kind: "tab", tab: "budget" });
      return true;
    };
    const onHash = () => {
      if (toBudget()) return;
      const r = parseHash();
      setToolRoute(r);
      if (r.tool) setView({ kind: "tab", tab: "tools" });
    };
    if (!toBudget() && toolRoute.tool) setView({ kind: "tab", tab: "tools" });
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // id は "files/upscale" のように画面の中のタブまで指定できる
  const openTool = (id: string) => {
    if (location.hash !== "#/" + id) location.hash = "#/" + id;
    else setToolRoute(parseHash());
  };
  const closeTool = () => {
    // きろくカレンダーなどで書き換えた内容を、こちらの画面でも読み直す
    void queryClient.invalidateQueries({ queryKey: ["kiroku"] });
    void queryClient.invalidateQueries({ queryKey: ["meibo"] });
    void queryClient.invalidateQueries({ queryKey: ["sitememo"] });
    if (location.hash) history.pushState(null, "", location.pathname + location.search);
    setToolRoute({ tool: null, sub: "" });
  };
  // 財布の記録が変わったら（家計簿の財布の画面・別タブ・以前のお小遣い帳のどこで変えても）、支出の表示も読み直す
  useEffect(() => {
    const onChange = () => {
      void queryClient.invalidateQueries({ queryKey: ["expenses"] });
      void queryClient.invalidateQueries({ queryKey: ["wallets"] });
      void queryClient.invalidateQueries({ queryKey: ["categories"] });
    };
    window.addEventListener(OKO_CHANGED, onChange);
    return () => window.removeEventListener(OKO_CHANGED, onChange);
  }, [queryClient]);
  const onOwnBar = useCallback((id: string) => setOwnBar((o) => (o[id] ? o : { ...o, [id]: true })), []);
  const onOpenMenu = useCallback(() => {
    closeTool();
    setView({ kind: "tab", tab: "tools" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const settingsQ = useQuery({
    queryKey: ["settings"],
    queryFn: () => api.getSettings({}),
  });
  const settings = settingsQ.data;

  const goTab = (tab: Tab) => {
    if (tool) closeTool();
    setView({ kind: "tab", tab });
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
  };
  const goNote = (note: NoteKind) => {
    if (tool) closeTool();
    setView({ kind: "note", note });
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
  };
  const goDiary = (date: string) => {
    setDiaryDate(date);
    goTab("diary");
  };

  const activeTab: Tab | null = view.kind === "tab" ? view.tab : null;

  const accentFor = (tab: Tab | null): string => {
    if (!settings) return "var(--accent)";
    switch (tab) {
      case "home":
        return settings.colorHome;
      case "sns":
        return settings.colorSns;
      case "diary":
        return settings.colorDiary;
      case "budget":
        return settings.colorBudget;
      default:
        return settings.colorHome;
    }
  };

  const headerTitle =
    view.kind === "note"
      ? NOTE_META[view.note].title
      : view.tab === "home"
        ? settings?.charName ?? "…"
        : view.tab === "sns"
          ? (settings?.snsName ?? "SNS")
          : view.tab === "diary"
            ? "日記"
            : view.tab === "budget"
              ? "家計簿"
              : view.tab === "tools"
                ? "ツール"
                : "設定";

  const navItems: { tab: Tab; label: string; icon: typeof Home }[] = [
    { tab: "home", label: "ホーム", icon: Home },
    { tab: "sns", label: "SNS", icon: MessagesSquare },
    { tab: "diary", label: "日記", icon: BookOpen },
    { tab: "budget", label: "家計簿", icon: Wallet },
    { tab: "tools", label: "ツール", icon: LayoutGrid },
  ];

  // 画面下のバー。日記の場所はきろくカレンダーを開くボタンにする（日記は右上のメニューとホームから開ける）
  const KIROKU = "kiroku-calendar";
  const kirokuOpen = tool === KIROKU;
  const barItems: { key: string; label: string; icon: typeof Home; active: boolean; color: string; onClick: () => void }[] = navItems.map((item) =>
    item.tab === "diary"
      ? {
          key: KIROKU, label: "きろく", icon: CalendarDays, active: kirokuOpen, color: accentFor("tools"),
          onClick: () => { setMenuOpen(false); if (!kirokuOpen) openTool(KIROKU); },
        }
      : {
          key: item.tab, label: item.label, icon: item.icon,
          active: activeTab === item.tab && !(item.tab === "tools" && kirokuOpen),
          color: accentFor(item.tab), onClick: () => goTab(item.tab),
        },
  );

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* header：きろくカレンダーと同じ形（左に名前、右に丸いアイコンボタン） */}
      <header className="sticky top-0 z-30 bg-[var(--bg)]/90 backdrop-blur pt-safe">
        <div className="max-w-xl mx-auto px-3 pt-3 pb-2 flex items-center justify-between gap-2 relative">
          <div className="flex items-center gap-1 min-w-0">
            {view.kind === "note" && (
              <button
                type="button"
                aria-label="もどる"
                onClick={() => goTab("home")}
                className="hub-icon-btn -ml-1"
              >
                <ChevronLeft size={22} />
              </button>
            )}
            <button
              type="button"
              onClick={() => goTab("home")}
              className="flex items-center gap-2 min-w-0 px-1"
              aria-label="ホームへ"
            >
              {settings && (
                <Avatar
                  name={settings.charName}
                  size={28}
                  variant={settings.birdColor}
                />
              )}
              <span className="text-[21px] font-bold text-[var(--text-strong)] truncate">
                {headerTitle}
              </span>
            </button>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {view.kind === "tab" && (
              <button
                type="button"
                aria-label="メニュー"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
                className="hub-icon-btn"
              >
                <Menu size={21} />
              </button>
            )}
            <button
              type="button"
              aria-label="設定を開く"
              onClick={() => goTab("more")}
              className="hub-icon-btn"
            >
              <Ellipsis size={21} />
            </button>
          </div>

          {menuOpen && view.kind === "tab" && (
            <div className="absolute right-3 top-full mt-1 w-52 hub-card shadow-lg p-1.5 z-40">
              {navItems.map((item) => (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => goTab(item.tab)}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-[15px] text-[var(--text-strong)] active:bg-[var(--surface-soft)]"
                >
                  {item.label}
                </button>
              ))}
              <div className="border-t border-[var(--border)] my-1" />
              {(Object.keys(NOTE_META) as NoteKind[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => goNote(kind)}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-[15px] text-[var(--text-strong)] active:bg-[var(--surface-soft)]"
                >
                  {NOTE_META[kind].title}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* main */}
      <main
        className={`max-w-xl mx-auto px-4 pb-32 ${
          view.kind === "tab" && (view.tab === "home" || view.tab === "budget")
            ? "dot-paper"
            : ""
        }`}
      >
        {settingsQ.isPending || !settings ? (
          <p className="text-sm text-[var(--dim)] text-center py-16">
            読み込み中…
          </p>
        ) : view.kind === "note" ? (
          view.note === "attendance"
            ? <AttendanceView accent={settings.colorHome} openTool={openTool} />
            : <NotesView kind={view.note} accent={settings.colorHome} />
        ) : view.tab === "home" ? (
          <HomeView
            settings={settings}
            goSns={() => goTab("sns")}
            goDiary={goDiary}
            goBudget={() => goTab("budget")}
            goNote={goNote}
            openTool={openTool}
          />
        ) : view.tab === "sns" ? (
          <SnsView settings={settings} openTool={openTool} />
        ) : view.tab === "diary" ? (
          <DiaryView
            settings={settings}
            date={diaryDate}
            setDate={setDiaryDate}
            openTool={openTool}
          />
        ) : view.tab === "budget" ? (
          <BudgetView settings={settings} openTool={openTool} />
        ) : view.tab === "tools" ? (
          <ToolsView openTool={openTool} accent={settings.colorHome} />
        ) : (
          <MoreView settings={settings} goNote={goNote} />
        )}
      </main>

      <ToolFrames
        current={tool}
        preload={anyTimerRunning() ? ["teiki-oshirase"] : []}
        sub={toolRoute.sub}
        ownBar={ownBar}
        onOwnBar={onOwnBar}
        onOpenMenu={onOpenMenu}
      />

      {/* bottom navigation */}
      <nav
        hidden={!!(tool && ownBar[tool])}
        className="fixed bottom-0 inset-x-0 z-30 bg-[var(--surface)]/90 backdrop-blur-xl border-t border-[var(--border)] pb-safe"
        aria-label="メインナビゲーション"
      >
        <div className="max-w-xl mx-auto grid grid-cols-5">
          {barItems.map((item) => {
            // ツールを開いているときに「ツール」を押すと一覧へ戻る
            return (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                aria-current={item.active ? "page" : undefined}
                className="flex flex-col items-center gap-0.5 py-2 min-h-14"
                style={{ color: item.active ? item.color : "var(--dim)" }}
              >
                <item.icon size={24} strokeWidth={item.active ? 2.3 : 1.8} />
                <span className="text-[10px] font-medium">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
