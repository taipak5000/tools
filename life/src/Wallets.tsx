// 家計簿の「財布」「振替」「グラフ」「集計」タブ。以前のお小遣い帳でできたことを、ここで全部できるようにする
import { useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowDownUp, ArrowLeftRight, ArrowUp, ChevronLeft, ChevronRight, Minus, Plus, Search, Scale, Wallet as WalletIcon2 } from "lucide-react";
import { ErrorNote, PrimaryButton, Sheet, inputCls, labelCls } from "./lib";
import {
  NO_WALLET_ID, PALETTE, addTx, addWallet, balance, dayKey, fromLocalInput, isFlow, monthEnd, monthStats,
  importOkozukai, mergeOkozukai, moveCategory, moveWallet, removeCategory, removeTx, removeWallet, saveCategory, saveSetting, toLocalInput,
  totalBalance, transfer, updateTx, updateWallet, useOko,
  type Category, type OkoData, type Tx, type Wallet,
} from "./walletStore";

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];
const GREEN = "#34a853";
const RED = "#d9534f";
const GRAY = "#8e8e93";

export const money = (n: number) => `${n < 0 ? "−" : ""}¥${Math.abs(Math.round(n)).toLocaleString("ja-JP")}`;
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(Math.round(n)).toLocaleString("ja-JP")}`;
const dateHeading = (iso: string) => {
  const d = new Date(iso), now = new Date();
  return `${d.getFullYear() === now.getFullYear() ? "" : `${d.getFullYear()}年`}${d.getMonth() + 1}月${d.getDate()}日（${WEEK[d.getDay()]}）`;
};
const hm = (iso: string) => { const d = new Date(iso); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };

// ---------- 小さな部品 ----------
function WalletBadge({ color, size = 32 }: { color: string; size?: number }) {
  return (
    <span className="rounded-xl flex items-center justify-center text-white shrink-0" style={{ background: color || GRAY, width: size, height: size }}>
      <WalletIcon2 size={size / 2} />
    </span>
  );
}
function Card({ title, right, children, accent }: { title?: string; right?: ReactNode; children: ReactNode; accent: string }) {
  return (
    <section className="hub-card p-4">
      {(title || right) && (
        <div className="flex items-center justify-between mb-3 gap-2">
          {title && <h2 className="font-dot text-sm" style={{ color: accent }}>{title}</h2>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}
function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="hub-tabs" role="tablist" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={String(v)} type="button" role="tab" aria-selected={value === v} className="hub-tab" onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}
function SmallBtn({ children, onClick, accent, label }: { children: ReactNode; onClick: () => void; accent?: string; label?: string }) {
  return (
    <button type="button" aria-label={label} onClick={onClick}
      className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold shrink-0"
      style={accent ? { background: accent, color: "#fff" } : { background: "var(--pill)", color: "var(--dim)" }}>
      {children}
    </button>
  );
}
function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {PALETTE.map((c) => (
        <button key={c} type="button" aria-label={c} aria-pressed={value === c} onClick={() => onChange(c)}
          className="w-8 h-8 rounded-full" style={{ background: c, outline: value === c ? "3px solid var(--text-strong)" : "none", outlineOffset: 2 }} />
      ))}
      <label className="w-8 h-8 rounded-full overflow-hidden relative" style={{ background: PALETTE.includes(value) ? "conic-gradient(red,yellow,lime,cyan,blue,magenta,red)" : value }} title="好きな色">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 opacity-0 w-full h-full" aria-label="好きな色" />
      </label>
    </div>
  );
}
function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center justify-between mt-4 text-[15px] text-[var(--text-strong)]">
      {label}
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="w-5 h-5" style={{ accentColor: "var(--accent)" }} />
    </label>
  );
}

function txTitle(d: OkoData, t: Tx) {
  const cat = t.categoryId ? d.categories.find((c) => c.id === t.categoryId) : undefined;
  return t.memo || cat?.name || { in: "入金", out: "出金", transfer: "振替", adjust: "残高の調整" }[t.kind];
}
function TxRow({ d, t, showWallet, onOpen }: { d: OkoData; t: Tx; showWallet?: boolean; onOpen: (t: Tx) => void }) {
  const other = t.transferId ? d.tx.find((x) => x.transferId === t.transferId && x.id !== t.id) : undefined;
  const otherW = other && d.wallets.find((w) => w.id === other.walletId);
  const cat = t.categoryId ? d.categories.find((c) => c.id === t.categoryId) : undefined;
  const w = d.wallets.find((x) => x.id === t.walletId);
  const parts = [hm(t.at)];
  if (showWallet && w) parts.push(w.name);
  if (t.kind === "transfer") parts.push(otherW ? (t.amount < 0 ? `→ ${otherW.name}` : `← ${otherW.name}`) : "振替");
  else if (t.kind === "adjust" && t.memo) parts.push("残高の調整");
  else if (cat && t.memo) parts.push(cat.name);
  const Icon = t.kind === "transfer" ? ArrowLeftRight : t.kind === "adjust" ? Scale : t.amount >= 0 ? Plus : Minus;
  const iconColor = t.kind === "transfer" ? "#5b7fa6" : t.kind === "adjust" ? GRAY : t.amount >= 0 ? GREEN : RED;
  return (
    <li>
      <button type="button" onClick={() => onOpen(t)} className="w-full flex items-center gap-2.5 py-2 text-left">
        <span className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ background: `${iconColor}22`, color: iconColor }}>
          <Icon size={16} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-bold text-[var(--text-strong)] truncate">{txTitle(d, t)}</span>
          <span className="block text-[11px] text-[var(--dim)] truncate">{parts.join("　")}</span>
        </span>
        <span className="text-sm font-bold shrink-0" style={{ color: t.amount >= 0 ? GREEN : "var(--text-strong)" }}>{signed(t.amount)}</span>
      </button>
    </li>
  );
}
/** 日付ごとにまとめた記録の一覧 */
function TxList({ d, list, showWallet, onOpen, empty }: { d: OkoData; list: Tx[]; showWallet?: boolean; onOpen: (t: Tx) => void; empty: string }) {
  if (!list.length) return <p className="text-sm text-[var(--dim)]">{empty}</p>;
  const groups: { key: string; items: Tx[] }[] = [];
  for (const t of list) {
    const k = dayKey(t.at);
    if (groups[groups.length - 1]?.key !== k) groups.push({ key: k, items: [] });
    groups[groups.length - 1]!.items.push(t);
  }
  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <div key={g.key}>
          <p className="text-[12px] font-bold text-[var(--dim)]">{dateHeading(g.items[0]!.at)}</p>
          <ul className="divide-y divide-[var(--border)]">
            {g.items.map((t) => <TxRow key={t.id} d={d} t={t} showWallet={showWallet} onOpen={onOpen} />)}
          </ul>
        </div>
      ))}
    </div>
  );
}
const newestFirst = (a: Tx, b: Tx) => new Date(b.at).getTime() - new Date(a.at).getTime();

// ---------- 財布タブ ----------
export function WalletsTab({ accent }: { accent: string }) {
  const d = useOko();
  const [detail, setDetail] = useState<string | null>(null);
  const [form, setForm] = useState<Wallet | "new" | null>(null);
  const [reorder, setReorder] = useState(false);
  const [search, setSearch] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [importMsg, setImportMsg] = useState("");
  const onImportFile = async (f: File) => {
    try {
      const raw: unknown = JSON.parse(await f.text());
      const { added } = mergeOkozukai(d, raw); // 先に数えるだけ（まだ保存しない）
      if (added.wallets + added.tx + added.categories === 0) {
        setImportMsg("このファイルの記録はすべて入っています。追加したものはありません。");
        return;
      }
      const cats = added.categories ? `・カテゴリ ${added.categories}件` : "";
      if (!confirm(`財布 ${added.wallets}件・記録 ${added.tx}件${cats}を追加します。今の財布と記録はそのまま残ります。よろしいですか？`)) return;
      const r = importOkozukai(raw);
      setImportMsg(`財布 ${r.wallets}件・記録 ${r.tx}件を追加しました。${r.skipped ? `すでに入っていた ${r.skipped}件は飛ばしました。` : ""}`);
    } catch (e) {
      setImportMsg("読み込めませんでした：" + (e instanceof Error ? e.message : String(e)));
    }
  };
  const now = new Date();
  const inIds = d.wallets.filter((w) => w.inTotal).map((w) => w.id);
  const st = monthStats(d, inIds, now.getFullYear(), now.getMonth());
  const detailWallet = detail ? d.wallets.find((w) => w.id === detail) : undefined;

  return (
    <div className="space-y-4">
      <section className="hub-card p-4 text-center">
        <p className="text-xs font-bold text-[var(--dim)]">合計残高</p>
        <p className="text-3xl font-bold text-[var(--text-strong)] mt-1">{money(totalBalance(d))}</p>
        <p className="text-xs mt-1 text-[var(--dim)]">
          {now.getMonth() + 1}月　<span style={{ color: GREEN }}>+{st.inc.toLocaleString("ja-JP")}</span>　<span style={{ color: RED }}>−{st.exp.toLocaleString("ja-JP")}</span>
        </p>
      </section>

      <Card accent={accent} title="財布" right={
        <div className="flex gap-1.5">
          {d.tx.length > 0 && <SmallBtn onClick={() => setSearch(true)} label="記録を探す"><Search size={13} />探す</SmallBtn>}
          {d.wallets.length > 1 && <SmallBtn onClick={() => setReorder((r) => !r)}><ArrowDownUp size={13} />{reorder ? "完了" : "並び替え"}</SmallBtn>}
        </div>
      }>
        {d.wallets.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">まだ財布がありません。「財布の中身」「貯金箱」のように、お金を置いている場所ごとに作ります。</p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {d.wallets.map((w, i) => (
              <li key={w.id} className="flex items-center gap-2.5 py-2">
                <button type="button" className="flex-1 min-w-0 flex items-center gap-2.5 text-left" onClick={() => (reorder ? setForm(w) : setDetail(w.id))}>
                  <WalletBadge color={w.color} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold text-[var(--text-strong)] truncate">
                      {w.name}
                      {!w.inTotal && <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[var(--pill)] text-[var(--dim)]">合計外</span>}
                    </span>
                  </span>
                  <span className="text-sm font-bold text-[var(--text-strong)] shrink-0">{money(balance(d, w.id))}</span>
                  {!reorder && <ChevronRight size={16} className="text-[var(--dim)] shrink-0" />}
                </button>
                {reorder && (
                  <span className="flex gap-1 shrink-0">
                    <button type="button" aria-label={`${w.name}を上へ`} disabled={i === 0} onClick={() => moveWallet(w.id, -1)} className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--pill)] text-[var(--dim)] disabled:opacity-30"><ArrowUp size={15} /></button>
                    <button type="button" aria-label={`${w.name}を下へ`} disabled={i === d.wallets.length - 1} onClick={() => moveWallet(w.id, 1)} className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--pill)] text-[var(--dim)] disabled:opacity-30"><ArrowDown size={15} /></button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={() => setForm("new")} className="mt-3 w-full rounded-lg py-2 text-sm font-bold border border-dashed border-[var(--border)]" style={{ color: accent }}>
          ＋ 財布を追加
        </button>
        {reorder && <p className="text-[11px] text-[var(--dim)] mt-2">矢印で並び替えます。名前をタップすると色や設定を変えられます。</p>}
        <button type="button" onClick={() => { if (fileRef.current) { fileRef.current.value = ""; fileRef.current.click(); } }}
          className="mt-2 w-full text-xs font-bold py-1.5 text-[var(--dim)]">
          以前のお小遣い帳の書き出しファイルを読み込む
        </button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden aria-label="お小遣い帳の書き出しファイル"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void onImportFile(f); }} />
        {importMsg && <p role="status" className="text-xs text-[var(--dim)] mt-1 text-center">{importMsg}</p>}
      </Card>

      {detailWallet && <WalletDetail accent={accent} w={detailWallet} onClose={() => setDetail(null)} onEdit={() => setForm(detailWallet)} />}
      {form && <WalletForm accent={accent} w={form === "new" ? null : form} onClose={() => setForm(null)} onDeleted={() => { setForm(null); setDetail(null); }} />}
      {search && <SearchSheet accent={accent} onClose={() => setSearch(false)} />}
    </div>
  );
}

function WalletDetail({ accent, w, onClose, onEdit }: { accent: string; w: Wallet; onClose: () => void; onEdit: () => void }) {
  const d = useOko();
  const [tx, setTx] = useState<{ kind: "in" | "out" } | Tx | null>(null);
  const [adjust, setAdjust] = useState(false);
  const now = new Date();
  const st = monthStats(d, [w.id], now.getFullYear(), now.getMonth());
  const list = d.tx.filter((t) => t.walletId === w.id).sort(newestFirst);
  return (
    <Sheet title={w.name} onClose={onClose}>
      <div className="rounded-[14px] p-4 text-center" style={{ background: `${w.color || GRAY}1f` }}>
        <p className="text-xs font-bold text-[var(--dim)]">残高{!w.inTotal && "（合計外）"}</p>
        <p className="text-3xl font-bold text-[var(--text-strong)] mt-1">{money(balance(d, w.id))}</p>
        <p className="text-xs mt-1 text-[var(--dim)]">
          {now.getMonth() + 1}月　<span style={{ color: GREEN }}>+{st.inc.toLocaleString("ja-JP")}</span>　<span style={{ color: RED }}>−{st.exp.toLocaleString("ja-JP")}</span>
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2 mt-3">
        <button type="button" onClick={() => setTx({ kind: "in" })} className="rounded-lg py-2.5 text-sm font-bold text-white" style={{ background: GREEN }}>＋ 入金</button>
        <button type="button" onClick={() => setTx({ kind: "out" })} className="rounded-lg py-2.5 text-sm font-bold text-white" style={{ background: RED }}>− 出金</button>
        <button type="button" onClick={() => setAdjust(true)} className="rounded-lg py-2 text-sm font-bold bg-[var(--pill)] text-[var(--text-strong)]">残高を合わせる</button>
        <button type="button" onClick={onEdit} className="rounded-lg py-2 text-sm font-bold bg-[var(--pill)] text-[var(--text-strong)]">財布を編集</button>
      </div>
      <div className="mt-4">
        <TxList d={d} list={list} onOpen={(t) => setTx(t)} empty="記録はまだありません。" />
      </div>
      {tx && <TxForm accent={accent} walletId={w.id} kind={"id" in tx ? undefined : tx.kind} tx={"id" in tx ? tx : undefined} onClose={() => setTx(null)} />}
      {adjust && <AdjustForm accent={accent} w={w} onClose={() => setAdjust(false)} />}
    </Sheet>
  );
}

function WalletForm({ accent, w, onClose, onDeleted }: { accent: string; w: Wallet | null; onClose: () => void; onDeleted: () => void }) {
  const d = useOko();
  const [name, setName] = useState(w?.name ?? "");
  const [color, setColor] = useState(w?.color ?? PALETTE[d.wallets.length % PALETTE.length]!);
  const [inTotal, setInTotal] = useState(w ? w.inTotal : true);
  const [initial, setInitial] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    if (!name.trim()) { setError("名前を入れてください"); return; }
    if (w) updateWallet(w.id, { name: name.trim(), color, inTotal });
    else addWallet({ name: name.trim(), color, inTotal, initial: Math.round(Number(initial) || 0) });
    onClose();
  };
  const del = () => {
    if (!w) return;
    const n = d.tx.filter((t) => t.walletId === w.id).length;
    if (!confirm(`「${w.name}」を削除しますか？${n ? `\n${n}件の記録も消えます。` : ""}`)) return;
    removeWallet(w.id);
    onDeleted();
  };
  return (
    <Sheet title={w ? "財布を編集" : "財布を追加"} onClose={onClose}>
      <label className={labelCls} htmlFor="w-name">名前</label>
      <input id="w-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="財布の中身、貯金箱 など" />
      {!w && (
        <>
          <label className={labelCls} htmlFor="w-init">今の残高（円）</label>
          <input id="w-init" className={inputCls} inputMode="numeric" value={initial} onChange={(e) => setInitial(e.target.value)} placeholder="0" />
        </>
      )}
      <Toggle label="合計に含める" checked={inTotal} onChange={setInTotal} />
      <p className={labelCls}>色</p>
      <ColorPicker value={color} onChange={setColor} />
      <ErrorNote message={error} />
      <PrimaryButton color={accent} onClick={save}>{w ? "保存する" : "追加する"}</PrimaryButton>
      {w && w.id !== NO_WALLET_ID && (
        <button type="button" onClick={del} className="w-full mt-3 py-2 text-sm font-bold" style={{ color: "var(--danger)" }}>この財布を削除</button>
      )}
      {w?.id === NO_WALLET_ID && <p className="text-[11px] text-[var(--dim)] mt-3">支出タブで財布を選ばずに記録した支出が入る財布です。消さずに残します。</p>}
    </Sheet>
  );
}

/** 入金・出金の記録と、記録の編集（振替・残高の調整の編集もここ） */
function TxForm({ accent, walletId, kind, tx, onClose }: { accent: string; walletId?: string; kind?: "in" | "out"; tx?: Tx; onClose: () => void }) {
  const d = useOko();
  const fixedKind = tx && (tx.kind === "transfer" || tx.kind === "adjust") ? tx.kind : null;
  const [k, setK] = useState<"in" | "out">(tx ? (tx.amount >= 0 ? "in" : "out") : (kind ?? "out"));
  const [amount, setAmount] = useState(tx ? String(Math.abs(tx.amount)) : "");
  const [cat, setCat] = useState(tx?.categoryId ?? "");
  const [memo, setMemo] = useState(tx?.memo ?? "");
  const [at, setAt] = useState(toLocalInput(tx?.at ?? new Date()));
  const [error, setError] = useState<string | null>(null);
  const w = d.wallets.find((x) => x.id === (tx?.walletId ?? walletId));
  const title = tx ? "記録を編集" : k === "in" ? `${w?.name ?? ""}に入金` : `${w?.name ?? ""}から出金`;
  const save = () => {
    const amt = Math.round(Math.abs(Number(amount)));
    if (!amt) { setError("金額を入れてください"); return; }
    const iso = fromLocalInput(at);
    if (tx) {
      if (fixedKind) updateTx(tx.id, { amount: Math.sign(tx.amount) * amt, memo: memo.trim(), at: iso });
      else updateTx(tx.id, { amount: k === "in" ? amt : -amt, kind: k, memo: memo.trim(), at: iso, categoryId: cat || undefined });
    } else if (w) {
      addTx({ walletId: w.id, amount: k === "in" ? amt : -amt, kind: k, memo: memo.trim(), at: iso, ...(cat ? { categoryId: cat } : {}) });
    }
    onClose();
  };
  const del = () => {
    if (!tx || !confirm(tx.transferId ? "この振替を削除しますか？（相手の財布の記録も消えます）" : "この記録を削除しますか？")) return;
    removeTx(tx.id);
    onClose();
  };
  return (
    <Sheet title={title} onClose={onClose}>
      {!fixedKind && <Seg label="入金か出金か" value={k} options={[["in", "入金"], ["out", "出金"]]} onChange={setK} />}
      {fixedKind && <p className="text-xs text-[var(--dim)]">{fixedKind === "transfer" ? "振替の記録です。金額を変えると相手の財布の記録も変わります。" : "残高の調整の記録です。"}</p>}
      <label className={labelCls} htmlFor="t-amount">金額（円）</label>
      <input id="t-amount" className={`${inputCls} text-xl font-bold`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" style={{ color: fixedKind ? undefined : k === "in" ? GREEN : RED }} />
      {!fixedKind && (
        <>
          <label className={labelCls} htmlFor="t-cat">カテゴリ</label>
          <select id="t-cat" className={inputCls} value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">なし</option>
            {d.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </>
      )}
      <label className={labelCls} htmlFor="t-memo">メモ</label>
      <input id="t-memo" className={inputCls} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="任意" />
      <label className={labelCls} htmlFor="t-at">日時</label>
      <input id="t-at" type="datetime-local" className={inputCls} value={at} onChange={(e) => setAt(e.target.value)} />
      <ErrorNote message={error} />
      <PrimaryButton color={accent} onClick={save}>{tx ? "保存する" : "記録する"}</PrimaryButton>
      {tx && <button type="button" onClick={del} className="w-full mt-3 py-2 text-sm font-bold" style={{ color: "var(--danger)" }}>{tx.transferId ? "この振替を削除" : "この記録を削除"}</button>}
    </Sheet>
  );
}

function AdjustForm({ accent, w, onClose }: { accent: string; w: Wallet; onClose: () => void }) {
  const d = useOko();
  const bal = balance(d, w.id);
  const [actual, setActual] = useState("");
  const [memo, setMemo] = useState("");
  const [at, setAt] = useState(toLocalInput(new Date()));
  const v = actual.trim() === "" ? null : Math.round(Number(actual));
  const save = () => {
    if (v === null || !Number.isFinite(v)) return;
    const diff = v - bal;
    if (diff !== 0) addTx({ walletId: w.id, amount: diff, kind: "adjust", memo: memo.trim(), at: fromLocalInput(at) });
    onClose();
  };
  return (
    <Sheet title="残高を合わせる" onClose={onClose}>
      <p className="text-xs text-[var(--dim)]">実際に数えた金額を入れると、差額が「残高の調整」として記録されます。記録上の残高は {money(bal)} です。</p>
      <label className={labelCls} htmlFor="a-actual">実際の残高（円）</label>
      <input id="a-actual" className={`${inputCls} text-xl font-bold`} inputMode="numeric" value={actual} onChange={(e) => setActual(e.target.value)} placeholder={String(bal)} />
      {v !== null && Number.isFinite(v) && <p className="text-xs mt-1 text-[var(--dim)]">差額 {signed(v - bal)}</p>}
      <label className={labelCls} htmlFor="a-memo">メモ</label>
      <input id="a-memo" className={inputCls} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="任意" />
      <label className={labelCls} htmlFor="a-at">日時</label>
      <input id="a-at" type="datetime-local" className={inputCls} value={at} onChange={(e) => setAt(e.target.value)} />
      <PrimaryButton color={accent} disabled={v === null} onClick={save}>保存する</PrimaryButton>
    </Sheet>
  );
}

// ---------- 振替タブ ----------
export function TransferTab({ accent }: { accent: string }) {
  const d = useOko();
  const ws = d.wallets;
  const last = (d.settings.lastTransfer ?? {}) as { from?: string; to?: string };
  // 前回の組み合わせがなければ、「財布なし」より普通の財布を先に選ぶ
  const ordered = [...ws.filter((w) => w.id !== NO_WALLET_ID), ...ws.filter((w) => w.id === NO_WALLET_ID)];
  const pickFrom = ws.some((w) => w.id === last.from) ? last.from! : ordered[0]?.id ?? "";
  const pickTo = ws.some((w) => w.id === last.to) && last.to !== pickFrom ? last.to! : ordered.find((w) => w.id !== pickFrom)?.id ?? "";
  const [from, setFrom] = useState(pickFrom);
  const [to, setTo] = useState(pickTo);
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const [at, setAt] = useState(toLocalInput(new Date()));
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [history, setHistory] = useState<Tx | null>(null);
  if (ws.length < 2) {
    return <Card accent={accent} title="振替"><p className="text-sm text-[var(--dim)]">振替には財布が2つ以上必要です。「財布」タブから追加してください。</p></Card>;
  }
  const fw = ws.find((w) => w.id === from), tw = ws.find((w) => w.id === to);
  const go = () => {
    const amt = Math.round(Math.abs(Number(amount)));
    if (!amt) { setError("金額を入れてください"); return; }
    if (!fw || !tw || from === to) { setError("違う財布を選んでください"); return; }
    transfer(from, to, amt, memo.trim(), fromLocalInput(at));
    setDone(`${fw.name} → ${tw.name} に ${money(amt)} 振替しました`);
    setAmount(""); setMemo(""); setError(null);
  };
  const recent = d.tx.filter((t) => t.kind === "transfer" && t.amount < 0).sort(newestFirst).slice(0, 10);
  const walletSelect = (id: string, value: string, onChange: (v: string) => void) => {
    const w = ws.find((x) => x.id === value);
    return (
      <div className="flex items-center gap-2.5">
        <WalletBadge color={w?.color ?? GRAY} />
        <select id={id} className={inputCls} value={value} onChange={(e) => { onChange(e.target.value); setDone(null); }}>
          {ws.map((x) => <option key={x.id} value={x.id}>{x.name}（{money(balance(d, x.id))}）</option>)}
        </select>
      </div>
    );
  };
  return (
    <div className="space-y-4">
      <Card accent={accent} title="振替">
        <label className={labelCls} htmlFor="tr-from">移動元</label>
        {walletSelect("tr-from", from, setFrom)}
        <div className="flex justify-center my-2">
          <button type="button" aria-label="移動元と移動先を入れ替え" onClick={() => { setFrom(to); setTo(from); }} className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--pill)] text-[var(--dim)]">
            <ArrowDownUp size={16} />
          </button>
        </div>
        <label className={labelCls} htmlFor="tr-to">移動先</label>
        {walletSelect("tr-to", to, setTo)}
        <label className={labelCls} htmlFor="tr-amount">金額（円）</label>
        <input id="tr-amount" className={`${inputCls} text-xl font-bold`} inputMode="numeric" value={amount} onChange={(e) => { setAmount(e.target.value); setDone(null); }} placeholder="0" />
        <label className={labelCls} htmlFor="tr-memo">メモ</label>
        <input id="tr-memo" className={inputCls} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="任意" />
        <label className={labelCls} htmlFor="tr-at">日時</label>
        <input id="tr-at" type="datetime-local" className={inputCls} value={at} onChange={(e) => setAt(e.target.value)} />
        <ErrorNote message={error} />
        <PrimaryButton color={accent} disabled={from === to} onClick={go}>振替する</PrimaryButton>
        {done && <p role="status" className="text-xs mt-2 text-center" style={{ color: GREEN }}>{done}</p>}
        <p className="text-[11px] text-[var(--dim)] mt-2">両方の財布に記録されます。片方を編集・削除すると、もう片方も変わります。</p>
      </Card>
      {recent.length > 0 && (
        <Card accent={accent} title="最近の振替">
          <TxList d={d} list={recent} showWallet onOpen={setHistory} empty="" />
        </Card>
      )}
      {history && <TxForm accent={accent} tx={history} onClose={() => setHistory(null)} />}
    </div>
  );
}

// ---------- グラフタブ（残高の推移） ----------
type ChartSet = { range: number; mode: "total" | "each" };
function chartMonths(d: OkoData, range: number) {
  const now = new Date();
  let start: Date;
  if (range > 0) start = new Date(now.getFullYear(), now.getMonth() - (range - 1), 1);
  else {
    const first = d.tx.reduce((m, t) => Math.min(m, new Date(t.at).getTime()), Infinity);
    const f = Number.isFinite(first) ? new Date(first) : now;
    start = new Date(f.getFullYear(), f.getMonth(), 1);
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    if (start > lastMonth) start = lastMonth;
  }
  const months: { y: number; m: number }[] = [];
  for (const c = new Date(start); c <= now; c.setMonth(c.getMonth() + 1)) months.push({ y: c.getFullYear(), m: c.getMonth() });
  return months;
}
const shortYen = (n: number) => {
  const a = Math.abs(n), s = n < 0 ? "−" : "";
  if (a >= 1e8) return `${s}${(a / 1e8).toFixed(a % 1e8 ? 1 : 0)}億`;
  if (a >= 1e4) return `${s}${(a / 1e4).toFixed(a % 1e4 ? 1 : 0)}万`;
  return `${s}${a.toLocaleString("ja-JP")}`;
};

export function ChartTab({ accent }: { accent: string }) {
  const d = useOko();
  const saved = d.settings.chart as Partial<ChartSet> | undefined;
  const [set, setSet] = useState<ChartSet>({ range: saved?.range ?? 12, mode: saved?.mode ?? "total" });
  const update = (p: Partial<ChartSet>) => { const n = { ...set, ...p }; setSet(n); saveSetting("chart", n); };
  const months = useMemo(() => chartMonths(d, set.range), [d, set.range]);
  const series = useMemo(() => (set.mode === "total"
    ? [{ name: "合計", color: accent, fill: true, values: months.map(({ y, m }) => totalBalance(d, monthEnd(y, m))) }]
    : d.wallets.map((w) => ({ name: w.name, color: w.color || GRAY, fill: false, values: months.map(({ y, m }) => balance(d, w.id, monthEnd(y, m))) }))), [d, months, set.mode, accent]);
  const [sel, setSel] = useState<number | null>(null);
  const selected = sel !== null && sel < months.length ? sel : months.length - 1;
  const svgRef = useRef<SVGSVGElement>(null);

  const W = 340, H = 200, P = { l: 46, r: 12, t: 10, b: 24 };
  const cw = W - P.l - P.r, ch = H - P.t - P.b;
  const all = series.flatMap((s) => s.values);
  let min = Math.min(0, ...all), max = Math.max(0, ...all);
  if (max === min) max = min + 1000;
  const span = max - min;
  max += span * 0.08; if (min < 0) min -= span * 0.08;
  const X = (i: number) => P.l + (months.length === 1 ? cw / 2 : (cw * i) / (months.length - 1));
  const Y = (v: number) => P.t + ch - ((v - min) / (max - min)) * ch;
  const every = Math.max(1, Math.ceil(months.length / Math.floor(cw / 34)));
  const pick = (clientX: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return;
    const x = ((clientX - r.left) / r.width) * W;
    let best = 0, bd = Infinity;
    months.forEach((_, i) => { const dd = Math.abs(X(i) - x); if (dd < bd) { bd = dd; best = i; } });
    setSel(best);
  };
  const ms = months[selected];
  const totals = months.map(({ y, m }) => totalBalance(d, monthEnd(y, m)));
  const inIds = d.wallets.filter((w) => w.inTotal).map((w) => w.id);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Seg label="期間" value={set.range} options={[[6, "6か月"], [12, "12か月"], [0, "全期間"]]} onChange={(range) => { update({ range }); setSel(null); }} />
        <Seg label="表示" value={set.mode} options={[["total", "合計"], ["each", "財布ごと"]]} onChange={(mode) => update({ mode })} />
      </div>
      <Card accent={accent}>
        {d.wallets.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">財布を作ると、残高の移り変わりがここに出ます。</p>
        ) : (
          <>
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-bold text-[var(--dim)]">{ms ? `${ms.y}年${ms.m + 1}月末` : ""}</span>
              <span className="text-lg font-bold text-[var(--text-strong)]">
                {ms ? (set.mode === "total" ? money(series[0]?.values[selected] ?? 0) : `合計 ${money(totals[selected] ?? 0)}`) : ""}
              </span>
            </div>
            <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="w-full mt-2 touch-none select-none" role="img" aria-label="残高の推移グラフ"
              onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); pick(e.clientX); }}
              onPointerMove={(e) => { if (e.buttons) pick(e.clientX); }}>
              <defs>
                <linearGradient id="oko-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={accent} stopOpacity="0.33" />
                  <stop offset="1" stopColor={accent} stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0, 1, 2, 3, 4].map((i) => {
                const v = min + ((max - min) * i) / 4, y = Y(v);
                return (
                  <g key={i}>
                    <line x1={P.l} x2={W - P.r} y1={y} y2={y} stroke="var(--border)" strokeWidth="1" />
                    <text x={P.l - 6} y={y} textAnchor="end" dominantBaseline="middle" fontSize="10" fill="var(--dim)">{shortYen(Math.round(v))}</text>
                  </g>
                );
              })}
              {min < 0 && <line x1={P.l} x2={W - P.r} y1={Y(0)} y2={Y(0)} stroke="var(--dim)" strokeWidth="1" />}
              {months.map(({ y, m }, i) => ((months.length - 1 - i) % every === 0
                ? <text key={i} x={X(i)} y={P.t + ch + 16} textAnchor="middle" fontSize="10" fill="var(--dim)">{m === 0 ? `${y}年` : `${m + 1}月`}</text> : null))}
              {months.length > 1 && <line x1={X(selected)} x2={X(selected)} y1={P.t} y2={P.t + ch} stroke="var(--dim)" strokeDasharray="3 4" />}
              {series.map((s) => {
                const pts = s.values.map((v, i) => `${X(i)},${Y(v)}`).join(" ");
                const base = Y(Math.max(min, 0));
                return (
                  <g key={s.name}>
                    {s.fill && <polygon points={`${X(0)},${base} ${pts} ${X(months.length - 1)},${base}`} fill="url(#oko-fill)" />}
                    <polyline points={pts} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
                    <circle cx={X(selected)} cy={Y(s.values[selected] ?? 0)} r="4.5" fill={s.color} />
                    <circle cx={X(selected)} cy={Y(s.values[selected] ?? 0)} r="2" fill="var(--surface)" />
                  </g>
                );
              })}
            </svg>
            {set.mode === "each" && (
              <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[11px] text-[var(--dim)]">
                {series.map((s) => (
                  <span key={s.name} className="inline-flex items-center gap-1">
                    <i className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: s.color }} />
                    {s.name} <b className="text-[var(--text-strong)]">{money(s.values[selected] ?? 0)}</b>
                  </span>
                ))}
              </div>
            )}
            <p className="text-[11px] text-[var(--dim)] mt-2">グラフをなぞると、その月の終わりの残高が見られます。</p>
          </>
        )}
      </Card>
      {d.wallets.length > 0 && (
        <Card accent={accent} title="月ごとの合計残高">
          <ul className="divide-y divide-[var(--border)]">
            {months.map(({ y, m }, i) => {
              const st = monthStats(d, inIds, y, m);
              const diff = i ? (totals[i] ?? 0) - (totals[i - 1] ?? 0) : null;
              return (
                <li key={`${y}-${m}`} className="flex items-center py-2">
                  <span className="flex-1">
                    <span className="block text-sm font-bold text-[var(--text-strong)]">{y}年{m + 1}月</span>
                    <span className="block text-[11px]"><span style={{ color: GREEN }}>+{st.inc.toLocaleString("ja-JP")}</span>　<span style={{ color: RED }}>−{st.exp.toLocaleString("ja-JP")}</span></span>
                  </span>
                  <span className="text-right">
                    <span className="block text-sm font-bold text-[var(--text-strong)]">{money(totals[i] ?? 0)}</span>
                    {diff !== null && <span className="block text-[11px]" style={{ color: diff >= 0 ? GREEN : RED }}>{signed(diff)}</span>}
                  </span>
                </li>
              );
            }).reverse()}
          </ul>
        </Card>
      )}
    </div>
  );
}

// ---------- 集計タブ（カテゴリ別の月間集計） ----------
export function SummaryTab({ accent }: { accent: string }) {
  const d = useOko();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [kind, setKind] = useState<"out" | "in">("out");
  const [drill, setDrill] = useState<{ title: string; list: Tx[] } | null>(null);
  const [cats, setCats] = useState(false);
  const isCurrent = ym.y === now.getFullYear() && ym.m === now.getMonth();
  const from = new Date(ym.y, ym.m, 1), to = monthEnd(ym.y, ym.m);
  const rows = d.tx.filter((t) => {
    if (!isFlow(t) || (kind === "out" ? t.amount >= 0 : t.amount < 0)) return false;
    const at = new Date(t.at);
    return at >= from && at <= to;
  });
  const total = rows.reduce((s, t) => s + Math.abs(t.amount), 0);
  const map = new Map<string, { amount: number; list: Tx[] }>();
  for (const t of rows) {
    const k = t.categoryId && d.categories.some((c) => c.id === t.categoryId) ? t.categoryId : "";
    const e = map.get(k) ?? { amount: 0, list: [] };
    e.amount += Math.abs(t.amount); e.list.push(t);
    map.set(k, e);
  }
  const items = [...map].map(([id, v]) => ({ id, cat: d.categories.find((c) => c.id === id), ...v })).sort((a, b) => b.amount - a.amount);
  const shift = (n: number) => { const x = new Date(ym.y, ym.m + n, 1); setYm({ y: x.getFullYear(), m: x.getMonth() }); };
  const label = kind === "out" ? "出金" : "入金";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="前の月" onClick={() => shift(-1)} className="w-10 h-10 flex items-center justify-center rounded-full bg-[var(--surface)] text-[var(--dim)]"><ChevronLeft size={18} /></button>
        <button type="button" onClick={() => setYm({ y: now.getFullYear(), m: now.getMonth() })} className="text-xl font-bold text-[var(--text-strong)]">{ym.y}年{ym.m + 1}月</button>
        <button type="button" aria-label="次の月" disabled={isCurrent} onClick={() => shift(1)} className="w-10 h-10 flex items-center justify-center rounded-full bg-[var(--surface)] text-[var(--dim)] disabled:opacity-30"><ChevronRight size={18} /></button>
      </div>
      <Seg label="出金か入金か" value={kind} options={[["out", "出金"], ["in", "入金"]]} onChange={setKind} />
      <section className="hub-card p-4 text-center">
        <p className="text-xs font-bold text-[var(--dim)]">{ym.m + 1}月の{label}合計　{rows.length}件</p>
        <p className="text-3xl font-bold text-[var(--text-strong)] mt-1">{money(total)}</p>
        {total > 0 && (
          <div className="flex h-2.5 rounded-full overflow-hidden mt-3">
            {items.map((it) => <i key={it.id || "none"} style={{ width: `${(it.amount / total) * 100}%`, background: it.cat?.color ?? GRAY }} />)}
          </div>
        )}
      </section>
      <Card accent={accent} title="カテゴリ別" right={<SmallBtn onClick={() => setCats(true)}>カテゴリを編集</SmallBtn>}>
        {items.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">この月の{label}はありません。‹ › で月を切り替えられます。</p>
        ) : (
          <ul className="space-y-3">
            {items.map((it) => (
              <li key={it.id || "none"}>
                <button type="button" className="w-full text-left" onClick={() => setDrill({ title: `${ym.m + 1}月の${it.cat?.name ?? "未分類"}（${label}）`, list: [...it.list].sort(newestFirst) })}>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-bold text-[var(--text-strong)] inline-flex items-center gap-1.5">
                      <i className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: it.cat?.color ?? GRAY }} />
                      {it.cat?.name ?? "未分類"}
                      <span className="text-[11px] font-medium text-[var(--dim)]">{Math.round((it.amount / total) * 100)}%・{it.list.length}件</span>
                    </span>
                    <span className="font-bold text-[var(--text-strong)]">{money(it.amount)}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-[var(--pill)] overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${(it.amount / total) * 100}%`, background: it.cat?.color ?? GRAY }} />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-[11px] text-[var(--dim)] mt-3">振替と残高の調整は集計に入れません。合計外の財布の記録は入れます。カテゴリをタップすると、その記録の一覧が見られます。</p>
      </Card>
      {drill && <DrillSheet accent={accent} title={drill.title} ids={drill.list.map((t) => t.id)} onClose={() => setDrill(null)} />}
      {cats && <CategoryEditor accent={accent} onClose={() => setCats(false)} />}
    </div>
  );
}

function DrillSheet({ accent, title, ids, onClose }: { accent: string; title: string; ids: string[]; onClose: () => void }) {
  const d = useOko();
  const [tx, setTx] = useState<Tx | null>(null);
  const list = d.tx.filter((t) => ids.includes(t.id)).sort(newestFirst);
  return (
    <Sheet title={title} onClose={onClose}>
      <TxList d={d} list={list} showWallet onOpen={setTx} empty="記録はありません。" />
      {tx && <TxForm accent={accent} tx={tx} onClose={() => setTx(null)} />}
    </Sheet>
  );
}

function CategoryEditor({ accent, onClose }: { accent: string; onClose: () => void }) {
  const d = useOko();
  const [form, setForm] = useState<Category | "new" | null>(null);
  const count = (id: string) => d.tx.filter((t) => t.categoryId === id).length;
  return (
    <Sheet title="カテゴリの編集" onClose={onClose}>
      {d.categories.length === 0 ? (
        <p className="text-sm text-[var(--dim)]">カテゴリがありません。「食費」「ゲーム」など、お金の使いみちごとに作ります。</p>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {d.categories.map((c, i) => (
            <li key={c.id} className="flex items-center gap-2 py-2">
              <button type="button" className="flex-1 min-w-0 flex items-center gap-2.5 text-left" onClick={() => setForm(c)}>
                <i className="inline-block w-4 h-4 rounded-full shrink-0" style={{ background: c.color }} />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-[var(--text-strong)] truncate">{c.name}</span>
                  <span className="block text-[11px] text-[var(--dim)]">{count(c.id)}件の記録</span>
                </span>
              </button>
              <button type="button" aria-label={`${c.name}を上へ`} disabled={i === 0} onClick={() => moveCategory(c.id, -1)} className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--pill)] text-[var(--dim)] disabled:opacity-30"><ArrowUp size={15} /></button>
              <button type="button" aria-label={`${c.name}を下へ`} disabled={i === d.categories.length - 1} onClick={() => moveCategory(c.id, 1)} className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--pill)] text-[var(--dim)] disabled:opacity-30"><ArrowDown size={15} /></button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => setForm("new")} className="mt-3 w-full rounded-lg py-2 text-sm font-bold border border-dashed border-[var(--border)]" style={{ color: accent }}>＋ カテゴリを追加</button>
      <p className="text-[11px] text-[var(--dim)] mt-2">カテゴリを削除しても記録は消えません。その記録は「未分類」になります。支出タブのカテゴリもここと同じです。</p>
      {form && <CategoryForm accent={accent} c={form === "new" ? null : form} count={form === "new" ? 0 : count(form.id)} onClose={() => setForm(null)} />}
    </Sheet>
  );
}

function CategoryForm({ accent, c, count, onClose }: { accent: string; c: Category | null; count: number; onClose: () => void }) {
  const d = useOko();
  const [name, setName] = useState(c?.name ?? "");
  const [color, setColor] = useState(c?.color ?? PALETTE[(d.categories.length * 2) % PALETTE.length]!);
  const [error, setError] = useState<string | null>(null);
  return (
    <Sheet title={c ? "カテゴリを編集" : "カテゴリを追加"} onClose={onClose}>
      <label className={labelCls} htmlFor="c-name">名前</label>
      <input id="c-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="食費、ゲーム など" />
      <p className={labelCls}>色</p>
      <ColorPicker value={color} onChange={setColor} />
      <ErrorNote message={error} />
      <PrimaryButton color={accent} onClick={() => {
        if (!name.trim()) { setError("名前を入れてください"); return; }
        saveCategory({ id: c?.id, name: name.trim(), color });
        onClose();
      }}>{c ? "保存する" : "追加する"}</PrimaryButton>
      {c && (
        <button type="button" className="w-full mt-3 py-2 text-sm font-bold" style={{ color: "var(--danger)" }} onClick={() => {
          if (!confirm(`「${c.name}」を削除しますか？${count ? `\n${count}件の記録は未分類になります。` : ""}`)) return;
          removeCategory(c.id);
          onClose();
        }}>このカテゴリを削除</button>
      )}
    </Sheet>
  );
}

// ---------- 記録を探す ----------
function SearchSheet({ accent, onClose }: { accent: string; onClose: () => void }) {
  const d = useOko();
  const now = new Date();
  const [q, setQ] = useState("");
  const [fromD, setFromD] = useState("");
  const [toD, setToD] = useState("");
  const [walletId, setWalletId] = useState("");
  const [catId, setCatId] = useState("");
  const [kind, setKind] = useState("");
  const [tx, setTx] = useState<Tx | null>(null);
  const k = (dt: Date) => dayKey(dt.toISOString());
  const presets: [string, string, string][] = [
    ["今月", k(new Date(now.getFullYear(), now.getMonth(), 1)), k(now)],
    ["先月", k(new Date(now.getFullYear(), now.getMonth() - 1, 1)), k(new Date(now.getFullYear(), now.getMonth(), 0))],
    ["3か月", k(new Date(now.getFullYear(), now.getMonth() - 2, 1)), k(now)],
    ["今年", k(new Date(now.getFullYear(), 0, 1)), k(now)],
    ["全期間", "", ""],
  ];
  const ql = q.trim().toLowerCase();
  const fromT = fromD ? new Date(`${fromD}T00:00:00`) : null;
  const toT = toD ? new Date(`${toD}T23:59:59.999`) : null;
  const list = d.tx.filter((t) => {
    if (walletId && t.walletId !== walletId) return false;
    if (catId === "__none" ? t.categoryId && d.categories.some((c) => c.id === t.categoryId) : catId && t.categoryId !== catId) return false;
    if (kind === "in" && (!isFlow(t) || t.amount < 0)) return false;
    if (kind === "out" && (!isFlow(t) || t.amount >= 0)) return false;
    if ((kind === "transfer" || kind === "adjust") && t.kind !== kind) return false;
    const at = new Date(t.at);
    if (fromT && at < fromT) return false;
    if (toT && at > toT) return false;
    if (ql) {
      const cat = d.categories.find((c) => c.id === t.categoryId);
      if (!`${t.memo ?? ""} ${cat?.name ?? ""}`.toLowerCase().includes(ql)) return false;
    }
    return true;
  }).sort(newestFirst);
  let inc = 0, exp = 0;
  for (const t of list) { if (!isFlow(t)) continue; if (t.amount > 0) inc += t.amount; else exp -= t.amount; }
  return (
    <Sheet title="記録を探す" onClose={onClose}>
      <input type="search" aria-label="メモで検索" className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="メモ・カテゴリで検索" />
      <div className="flex flex-wrap gap-1.5 mt-2">
        {presets.map(([l, a, b]) => (
          <button key={l} type="button" onClick={() => { setFromD(a); setToD(b); }} aria-pressed={fromD === a && toD === b}
            className="rounded-full px-3 py-1 text-xs font-bold"
            style={fromD === a && toD === b ? { background: accent, color: "#fff" } : { background: "var(--pill)", color: "var(--dim)" }}>{l}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className={labelCls} htmlFor="s-from">開始</label><input id="s-from" type="date" className={inputCls} value={fromD} onChange={(e) => setFromD(e.target.value)} /></div>
        <div><label className={labelCls} htmlFor="s-to">終了</label><input id="s-to" type="date" className={inputCls} value={toD} onChange={(e) => setToD(e.target.value)} /></div>
      </div>
      <label className={labelCls} htmlFor="s-wallet">財布</label>
      <select id="s-wallet" className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
        <option value="">すべて</option>
        {d.wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
      </select>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={labelCls} htmlFor="s-cat">カテゴリ</label>
          <select id="s-cat" className={inputCls} value={catId} onChange={(e) => setCatId(e.target.value)}>
            <option value="">すべて</option><option value="__none">未分類</option>
            {d.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="s-kind">種類</label>
          <select id="s-kind" className={inputCls} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">すべて</option><option value="in">入金</option><option value="out">出金</option><option value="transfer">振替</option><option value="adjust">残高の調整</option>
          </select>
        </div>
      </div>
      <p className="text-xs font-bold text-[var(--dim)] mt-4 mb-2">
        {list.length}件　<span style={{ color: GREEN }}>+{inc.toLocaleString("ja-JP")}</span>　<span style={{ color: RED }}>−{exp.toLocaleString("ja-JP")}</span>
      </p>
      <TxList d={d} list={list.slice(0, 300)} showWallet onOpen={setTx} empty="見つかりませんでした。条件を変えてみてください。" />
      {list.length > 300 && <p className="text-[11px] text-[var(--dim)] mt-2">新しい300件まで出しています。期間をしぼると古い記録も見られます。</p>}
      {tx && <TxForm accent={accent} tx={tx} onClose={() => setTx(null)} />}
    </Sheet>
  );
}
