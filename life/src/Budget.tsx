import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { api, type ApiResponse } from "./api";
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

const CATEGORIES = ["食費", "外食費", "交通", "日用品", "交際", "趣味", "その他"];
const BAR = "#bd8593"; // dusty brownish pink

export function BudgetView({ settings }: { settings: Settings }) {
  const accent = settings.colorBudget;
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

  const del = useMutation({
    mutationFn: (id: number) => api.deleteExpense({ id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["expenses"] }),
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
              <li key={e.id} className="flex items-center gap-2">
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
                  onClick={() => del.mutate(e.id)}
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
          initialDate={selectedDate}
          onClose={() => setAdding(false)}
        />
      )}
      {editing && (
        <ExpenseForm
          accent={accent}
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
  initialDate,
  initial,
  onClose,
}: {
  accent: string;
  initialDate: string;
  initial?: Expense;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [date, setDate] = useState(initial?.date ?? initialDate);
  const [category, setCategory] = useState(initial?.category ?? "食費");
  const [amount, setAmount] = useState(
    initial ? String(initial.amount) : "",
  );
  const [memo, setMemo] = useState(initial?.memo ?? "");
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async () =>
      initial
        ? await api.updateExpense({
            id: initial.id,
            date,
            category: category.trim() || "その他",
            amount: Math.floor(Number(amount)),
            memo: memo.trim(),
          })
        : await api.addExpense({
            date,
            category: category.trim() || "その他",
            amount: Math.floor(Number(amount)),
            memo: memo.trim(),
          }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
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
