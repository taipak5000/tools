import { useMemo, useState } from "react";
import { ExternalLink, Scale } from "lucide-react";
// おとくチェック本体の計算処理をそのまま使う（同じ結果になるように）
// @ts-expect-error 型定義のない素の JavaScript モジュール
import { compare, parseQuantityInput, UNIT_CATEGORY } from "../../otoku-checker/calc.js";
import { inputCls, yen } from "./lib";

const RECORDS_KEY = "otokuChecker.records.v1";
const UNITS = Object.keys(UNIT_CATEGORY as Record<string, string>);
type Item = { name: string; price: string; qty: string; unit: string };
type Res = { ok: boolean; category?: string; pricePerBase?: number; displayValue?: number; displayLabel?: string; error?: string };
type Rec = { id: string; createdAt: string; name: string; price: number; displayValue: number; displayLabel: string; category: string; pricePerBase: number };

function loadRecords(): Rec[] {
  try { const r = JSON.parse(localStorage.getItem(RECORDS_KEY) || "[]"); return Array.isArray(r) ? r : []; } catch { return []; }
}
// 容量欄に「500g」と単位まで書いたら、単位の選択を自動で合わせる
function resolve(it: Item) {
  const p = parseQuantityInput(it.qty) as { value: number; unit: string | null };
  return { price: it.price.normalize("NFKC"), qty: p.value, unit: p.unit ?? it.unit, multipack: false, packCount: null };
}
const fmtUnit = (r: Res) => (r.ok ? `${r.displayLabel}あたり ${yen(Math.round((r.displayValue ?? 0) * 100) / 100)}` : "");

export function OtokuCard({ accent, openTool }: { accent: string; openTool: (id: string) => void }) {
  const [a, setA] = useState<Item>({ name: "", price: "", qty: "", unit: "g" });
  const [b, setB] = useState<Item>({ name: "", price: "", qty: "", unit: "g" });
  const [records, setRecords] = useState(loadRecords);
  const [saved, setSaved] = useState("");
  const result = useMemo(() => compare(resolve(a), resolve(b)) as { status: string; cheaper?: "A" | "B" | "tie"; percentCheaper?: number; resA: Res; resB: Res }, [a, b]);

  const save = (it: Item, r: Res) => {
    if (!r.ok) return;
    const x = resolve(it);
    const rec = {
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      createdAt: new Date().toISOString(),
      name: it.name.trim() || "(名称未設定)", memo: "", price: Number(x.price), qty: Number(x.qty), unit: x.unit,
      multipack: false, packCount: null, packUnit: null,
      category: r.category, pricePerBase: r.pricePerBase, displayValue: r.displayValue, displayLabel: r.displayLabel,
    };
    const list = [rec, ...loadRecords()];
    localStorage.setItem(RECORDS_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent("life:tool-changed", { detail: "otoku-checker" }));
    setRecords(list as Rec[]);
    setSaved(rec.name);
    setTimeout(() => setSaved(""), 2000);
  };

  const row = (label: "A" | "B", it: Item, set: (v: Item) => void, r: Res) => {
    const win = result.status === "ok" && result.cheaper === label;
    return (
      <div className="rounded-2xl p-2.5 border" style={{ borderColor: win ? accent : "var(--border)", background: win ? "var(--surface-soft)" : "transparent" }}>
        <div className="flex items-center gap-1.5 mb-1.5">
          <span className="w-6 h-6 rounded-full grid place-items-center text-xs font-bold text-white shrink-0" style={{ background: win ? accent : "#a8b3c0" }}>{label}</span>
          <input aria-label={`商品${label}の名前`} className={inputCls} placeholder="商品名（任意）" value={it.name} onChange={(e) => set({ ...it, name: e.target.value })} />
        </div>
        <div className="grid grid-cols-[1fr_1fr_auto] gap-1.5">
          <input aria-label={`商品${label}の値段`} className={inputCls} inputMode="decimal" placeholder="値段(円)" value={it.price} onChange={(e) => set({ ...it, price: e.target.value })} />
          <input aria-label={`商品${label}の容量`} className={inputCls} placeholder="容量 例:500g" value={it.qty} onChange={(e) => set({ ...it, qty: e.target.value })} />
          <select aria-label={`商品${label}の単位`} className={inputCls} value={it.unit} onChange={(e) => set({ ...it, unit: e.target.value })}>
            {UNITS.map((u) => <option key={u}>{u}</option>)}
          </select>
        </div>
        {r.ok && (
          <div className="flex items-center justify-between mt-1.5">
            <span className="text-xs text-[var(--text-strong)]">{fmtUnit(r)}</span>
            <button type="button" onClick={() => save(it, r)} className="text-[11px] font-bold" style={{ color: accent }}>記録する</button>
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="hub-card p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-dot text-sm inline-flex items-center gap-1.5" style={{ color: accent }}><Scale size={15} /> おとくチェック</h2>
        <button type="button" onClick={() => openTool("otoku-checker")} className="inline-flex items-center gap-1 text-xs font-bold text-[var(--dim)]">
          記録 {records.length}件 <ExternalLink size={12} />
        </button>
      </div>
      <div className="space-y-2">
        {row("A", a, setA, result.resA)}
        {row("B", b, setB, result.resB)}
      </div>
      <p role="status" className="text-sm font-bold text-center mt-3 min-h-5" style={{ color: accent }}>
        {saved ? `「${saved}」を記録しました`
          : result.status === "ok"
            ? result.cheaper === "tie" ? "どちらも同じ単価です" : `${result.cheaper}のほうが ${(result.percentCheaper ?? 0).toFixed(1)}% お得`
            : result.status === "category-mismatch" ? "単位の種類が違うので比べられません" : ""}
      </p>
      {records.length > 0 && (
        <ul className="mt-2 border-t border-[var(--border)] pt-2 space-y-1">
          {records.slice(0, 3).map((r) => (
            <li key={r.id} className="flex items-center justify-between text-xs">
              <span className="truncate text-[var(--text-strong)]">{r.name}</span>
              <span className="shrink-0 text-[var(--dim)] ml-2">{r.displayLabel}あたり {yen(Math.round(r.displayValue * 100) / 100)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
