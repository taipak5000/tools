import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { api, type ApiResponse } from "./api";
import { OtokuCard } from "./Otoku";
import { ChartTab, SummaryTab, TransferTab, WalletsTab, money } from "./Wallets";
import {
ErrorNote,
FIELDS,
PrimaryButton,
Sheet,
WEEKDAYS,
formatMonthLabel,
inputCls,
labelCls,
monthOf,
pad,
shiftMonth,
todayStr,
yen,
} from "./lib";

type Settings = ApiResponse<typeof api, "getSettings">;
type Expense = ApiResponse<typeof api, "listExpenses">["expenses"][number];

const BAR = "#bd8593"; // dusty brownish pink

type WalletInfo = ApiResponse<typeof api, "listWallets">["wallets"][number];
const LAST_WALLET_KEY = "life:lastWallet";

type BudgetTab = "spend" | "wallets" | "transfer" | "chart" | "summary";
const BUDGET_TABS: [BudgetTab, string][] = [["spend", "支出"], ["wallets", "財布"], ["transfer", "振替"], ["chart", "グラフ"], ["summary", "集計"]];
const BUDGET_TAB_KEY = "life:budgetTab";

// 家計簿。以前のお小遣い帳の財布・振替・グラフ・集計もここに入っている（データは同じ okozukai.v1）
export function BudgetView({ settings, openTool }: { settings: Settings; openTool: (id: string) => void }) {
  const accent = settings.colorBudget;
  const [tab, setTabState] = useState<BudgetTab>(() => {
    let t = "";
    try { t = sessionStorage.getItem(BUDGET_TAB_KEY) ?? ""; } catch { /* noop */ }
    return BUDGET_TABS.some(([k]) => k === t) ? (t as BudgetTab) : "spend";
  });
  const setTab = (t: BudgetTab) => {
    setTabState(t);
    try { sessionStorage.setItem(BUDGET_TAB_KEY, t); } catch { /* noop */ }
    window.scrollTo({ top: 0 });
  };
  return (
    <div className="space-y-4">
      <div className="hub-tabs overflow-x-auto" role="tablist" aria-label="家計簿タブ">
        {BUDGET_TABS.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className="hub-tab">{l}</button>
        ))}
      </div>
      {tab === "spend" && <SpendingTab accent={accent} openTool={openTool} setTab={setTab} />}
      {tab === "wallets" && <WalletsTab accent={accent} />}
      {tab === "transfer" && <TransferTab accent={accent} />}
      {tab === "chart" && <ChartTab accent={accent} />}
      {tab === "summary" && <SummaryTab accent={accent} />}
    </div>
  );
}

function SpendingTab({ accent, openTool, setTab }: { accent: string; openTool: (id: string) => void; setTab: (t: BudgetTab) => void }) {
  const [month, setMonth] = useState(() => monthOf(todayStr()));
  const [selectedDate, setSelectedDate] = useState<string>(todayStr());
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const queryClient = useQueryClient();

  const expensesQ = useQuery({
    queryKey: ["expenses", month],
    queryFn: () => api.listExpenses({ month }),
  });
  const expenses = useMemo(
    () => expensesQ.data?.expenses ?? [],
    [expensesQ.data],
  );
  const walletsQ = useQuery({
    queryKey: ["wallets", month],
    queryFn: () => api.listWallets({ month }),
  });
  const wallets = walletsQ.data?.wallets ?? [];

  const del = useMutation({
    mutationFn: (e: Expense) => api.deleteExpense({ id: e.id, txId: e.txId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      queryClient.invalidateQueries({ queryKey: ["wallets"] });
    },
    onError: () => {},
  });

  const byCategory = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    for (const e of expenses) {
      const cur = map.get(e.category) ?? { count: 0, total: 0 };
      cur.count += 1;
      cur.total += e.amount;
      map.set(e.category, cur);
    }
    return [...map.entries()]
      .map(([category, v]) => ({ category, ...v }))
      .sort((a, b) => b.total - a.total);
  }, [expenses]);

  const byDay = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of expenses) {
      map.set(e.date, (map.get(e.date) ?? 0) + e.amount);
    }
    return map;
  }, [expenses]);

  const monthTotal = expenses.reduce((sum, e) => sum + e.amount, 0);
  const daysWithSpend = byDay.size;
  const dailyAvg = daysWithSpend ? Math.round(monthTotal / daysWithSpend) : 0;
  const maxDay = Math.max(0, ...byDay.values());
  const maxCategory = byCategory[0]?.total ?? 0;

  const [y = 1970, m = 1] = month.split("-").map(Number);
  const firstDow = new Date(y, m - 1, 1).getDay();
  const daysInMonth = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from(
      { length: daysInMonth },
      (_, i) => `${month}-${pad(i + 1)}`,
    ),
  ];

  const selectedExpenses = expenses.filter((e) => e.date === selectedDate);

  const pickMonth = (next: string) => {
    setMonth(next);
    setSelectedDate(
      monthOf(todayStr()) === next ? todayStr() : `${next}-01`,
    );
  };

  return (
    <div className="space-y-4">
      {/* month selector */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label="前の月"
          onClick={() => pickMonth(shiftMonth(month, -1))}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-[var(--surface)] border border-[var(--border)] text-[var(--dim)]"
        >
          <ChevronLeft size={18} />
        </button>
        <p className="font-dot text-xl text-[var(--text-strong)]">
          {formatMonthLabel(month)}
        </p>
        <button
          type="button"
          aria-label="次の月"
          onClick={() => pickMonth(shiftMonth(month, 1))}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-[var(--surface)] border border-[var(--border)] text-[var(--dim)]"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      <p className="text-center font-dot text-sm" style={{ color: accent }}>
        今月の支出 合計 {yen(monthTotal)}
      </p>

      {/* 財布の残高（くわしくは「財布」タブ） */}
      <button type="button" onClick={() => setTab("wallets")} className="hub-card p-4 w-full flex items-center gap-2.5 text-left">
        <span className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0" style={{ background: BAR }}>
          <Wallet size={16} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-bold text-[var(--text-strong)]">財布の合計残高</span>
          <span className="block text-[11px] text-[var(--dim)]">
            {wallets.length ? `財布${wallets.length}つ・入金や振替は「財布」「振替」タブで` : "「財布」タブで財布を作ると、支出を財布から払えます"}
          </span>
        </span>
        <span className="text-sm font-bold text-[var(--text-strong)] shrink-0">{money(walletsQ.data?.total ?? 0)}</span>
        <ChevronRight size={16} className="text-[var(--dim)] shrink-0" />
      </button>

      {/* category summary */}
      <section className="hub-card p-4">
        <h2 className="font-dot text-sm mb-3" style={{ color: accent }}>
          カテゴリ別
        </h2>
        {expensesQ.isPending ? (
          <p className="text-sm text-[var(--dim)]">読み込み中…</p>
        ) : byCategory.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">今月の支出はまだありません。</p>
        ) : (
          <ul className="space-y-3">
            {byCategory.map((c) => (
              <li key={c.category}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-bold text-[var(--text-strong)]">
                    {c.category}
                    <span className="ml-2 text-[11px] font-medium text-[var(--dim)]">
                      {c.count}件
                    </span>
                  </span>
                  <span className="font-dot text-[var(--text-strong)]">
                    {yen(c.total)}
                  </span>
                </div>
                <div className="mt-1 h-2.5 rounded-full bg-[var(--pill)] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${maxCategory ? (c.total / maxCategory) * 100 : 0}%`,
                      background: BAR,
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* daily calendar */}
      <section className="hub-card p-4 relative">
        <div className="flex items-center justify-between mb-1">
          <h2 className="font-dot text-sm" style={{ color: accent }}>
            日ごとの支出
          </h2>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-xs font-bold text-white shadow"
            style={{ background: accent }}
          >
            <Plus size={14} /> 記録する
          </button>
        </div>
        <p className="text-xs text-[var(--dim)]">
          支出があった日 {daysWithSpend}日 ・ 1日平均 {yen(dailyAvg)}
        </p>
        <p className="text-[11px] text-[var(--dim)] mt-0.5 mb-3">
          色が濃い日ほど支出が多めです。日付をタップすると、その日の内訳が見られます。
        </p>
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((w, i) => (
            <span
              key={w}
              className="text-[11px] font-bold py-1"
              style={{
                color: i === 0 ? "#c05b6b" : i === 6 ? "#5b7fa6" : "var(--dim)",
              }}
            >
              {w}
            </span>
          ))}
          {cells.map((date, i) =>
            date === null ? (
              <span key={`blank-${i}`} />
            ) : (
              <button
                key={date}
                type="button"
                onClick={() => setSelectedDate(date)}
                aria-label={`${date}の内訳`}
                aria-pressed={selectedDate === date}
                className="rounded-lg py-1.5 px-0.5 min-h-11"
                style={{
                  background:
                    (byDay.get(date) ?? 0) > 0 && maxDay > 0
                      ? `rgba(189, 133, 147, ${0.14 + 0.5 * ((byDay.get(date) ?? 0) / maxDay)})`
                      : "transparent",
                  outline:
                    selectedDate === date
                      ? `2px solid ${accent}`
                      : "1px solid var(--border)",
                }}
              >
                <span className="block text-xs font-bold text-[var(--text-strong)]">
                  {Number(date.slice(8))}
                </span>
                {(byDay.get(date) ?? 0) > 0 && (
                  <span className="block font-dot text-[9px] text-[var(--text)] leading-tight">
                    {yen(byDay.get(date) ?? 0)}
                  </span>
                )}
              </button>
            ),
          )}
        </div>
      </section>

      <OtokuCard accent={accent} openTool={openTool} />

      {/* selected day breakdown */}
      <section className="hub-card p-4">
        <h2 className="font-dot text-sm mb-3" style={{ color: accent }}>
          {selectedDate.slice(5).replace("-", "/")} の内訳
        </h2>
        {selectedExpenses.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">この日の支出はありません。</p>
        ) : (
          <ul className="space-y-2.5">
            {selectedExpenses.map((e) => (
              <li key={e.txId ?? e.id} className="flex items-center gap-2">
                <span
                  className="text-[11px] font-bold text-white rounded-full px-2.5 py-0.5 shrink-0"
                  style={{ background: BAR }}
                >
                  {e.category}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium text-[var(--text-strong)] truncate">
                    {e.memo || "（メモなし）"}
                  </span>
                  {e.walletName && (
                    <span className="block text-[11px] text-[var(--dim)] truncate">{e.walletName}から</span>
                  )}
                </span>
                <span className="font-dot text-sm text-[var(--text-strong)] shrink-0">
                  {yen(e.amount)}
                </span>
                <button
                  type="button"
                  aria-label="支出を編集"
                  onClick={() => setEditing(e)}
                  className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--dim)] shrink-0"
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  aria-label="支出を削除"
                  onClick={() => del.mutate(e)}
                  className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--dim)] shrink-0"
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {adding && (
        <ExpenseForm
          accent={accent}
          wallets={wallets}
          initialDate={selectedDate}
          onClose={() => setAdding(false)}
        />
      )}
      {editing && (
        <ExpenseForm
          accent={accent}
          wallets={wallets}
          initialDate={editing.date}
          initial={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function ExpenseForm({
  accent,
  wallets,
  initialDate,
  initial,
  onClose,
}: {
  accent: string;
  wallets: WalletInfo[];
  initialDate: string;
  initial?: Expense;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  // カテゴリは財布の記録と共通（「集計」タブの「カテゴリを編集」で並び替え・色の変更ができる）
  const catsQ = useQuery({ queryKey: ["categories"], queryFn: () => api.listCategories({}) });
  const CATEGORIES = (catsQ.data?.categories ?? []).map((c) => c.name);
  const [date, setDate] = useState(initial?.date ?? initialDate);
  const [category, setCategory] = useState(initial?.category ?? "食費");
  const [amount, setAmount] = useState(
    initial ? String(initial.amount) : "",
  );
  const [memo, setMemo] = useState(initial?.memo ?? "");
  // 新しく記録するときは、前回財布払いに使った財布を選んでおく（無ければ最初の財布）
  const defaultWallet = () => {
    let last = "";
    try { last = localStorage.getItem(LAST_WALLET_KEY) ?? ""; } catch { /* noop */ }
    return wallets.some((w) => w.id === last) ? last : (wallets[0]?.id ?? "");
  };
  const [walletId, setWalletId] = useState<string>(() => (initial ? initial.walletId ?? "" : defaultWallet()));
  // 財布の一覧が後から読み込まれた場合も、まだ触っていなければ既定の財布を入れる
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!initial && !touched && !walletId && wallets.length) setWalletId(defaultWallet());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallets]);
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async () =>
      initial
        ? await api.updateExpense({
            id: initial.id,
            txId: initial.txId,
            walletId: walletId || null,
            date,
            category: category.trim() || "その他",
            amount: Math.floor(Number(amount)),
            memo: memo.trim(),
          })
        : await api.addExpense({
            walletId: walletId || null,
            date,
            category: category.trim() || "その他",
            amount: Math.floor(Number(amount)),
            memo: memo.trim(),
          }),
    onSuccess: () => {
      // 「財布なし」で記録したときは覚えている財布を消さない
      if (walletId) { try { localStorage.setItem(LAST_WALLET_KEY, walletId); } catch { /* noop */ } }
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      queryClient.invalidateQueries({ queryKey: ["wallets"] });
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      onClose();
    },
    onError: (e) =>
      setError(e instanceof Error ? e.message : "保存できませんでした"),
  });

  const submit = () => {
    const n = Number(amount);
    if (!amount.trim() || !Number.isFinite(n) || n < 1) {
      setError("金額を入力してください");
      return;
    }
    if (!date) {
      setError("日付を選んでください");
      return;
    }
    save.mutate();
  };

  return (
    <Sheet title={initial ? "支出を編集" : "支出を記録"} onClose={onClose}>
      <label className={labelCls} htmlFor="exp-date">
        日付
      </label>
      <input
        id="exp-date"
        type="date"
        className={inputCls}
        value={date}
        onChange={(e) => setDate(e.target.value)}
      />
      <label className={labelCls}>カテゴリ</label>
      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            aria-pressed={category === c}
            className="rounded-full px-3.5 py-1.5 text-xs font-bold"
            style={
              category === c
                ? { background: BAR, color: "#fff" }
                : { background: "var(--pill)", color: "var(--dim)" }
            }
          >
            {c}
          </button>
        ))}
      </div>
      <input
        aria-label="カテゴリ（自由入力）"
        className={`${inputCls} mt-2`}
        {...FIELDS.addExpense.category} {...FIELDS.updateExpense.category}
        value={category}
        onChange={(e) => setCategory(e.target.value)}
        placeholder="カテゴリ名"
      />
      <label className={labelCls} htmlFor="exp-amount">
        金額（円）
      </label>
      <input
        id="exp-amount"
        className={inputCls}
        {...FIELDS.addExpense.amount} {...FIELDS.updateExpense.amount}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        inputMode="numeric"
        placeholder="例：1200"
      />
      <label className={labelCls} htmlFor="exp-wallet">支払った財布</label>
      <select id="exp-wallet" className={inputCls} value={walletId} onChange={(e) => { setTouched(true); setWalletId(e.target.value); }}>
        <option value="">財布なし</option>
        {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}（残高 {yen(w.balance)}）</option>)}
      </select>
      <label className={labelCls} htmlFor="exp-memo">
        内容・メモ
      </label>
      <input
        id="exp-memo"
        className={inputCls}
        {...FIELDS.addExpense.memo} {...FIELDS.updateExpense.memo}
        value={memo}
        onChange={(e) => setMemo(e.target.value)}
        placeholder="例：スーパーで食材"
      />
      <ErrorNote message={error} />
      <PrimaryButton color={accent} disabled={save.isPending} onClick={submit}>
        保存する
      </PrimaryButton>
    </Sheet>
  );
}
