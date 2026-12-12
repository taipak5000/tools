import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { CockatielAvatarSVG, type BirdVariant } from "./Character";
// 元はサーバー側の入力制約から自動生成していた属性。端末内保存版では空の属性を返す。
type FieldProps = Record<string, never>;
export const FIELDS = new Proxy(
  {},
  { get: () => new Proxy({}, { get: () => ({}) }) },
) as { [action: string]: { [field: string]: FieldProps } };

// ---------- date helpers (local calendar dates, YYYY-MM-DD) ----------

export function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayStr(): string {
  return toDateStr(new Date());
}

export function parseDateStr(s: string): Date {
  const [y = 1970, m = 1, d = 1] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = parseDateStr(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

export const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

export function formatJPDate(s: string): string {
  const d = parseDateStr(s);
  return `${d.getMonth() + 1}月${d.getDate()}日（${WEEKDAYS[d.getDay()] ?? ""}）`;
}

export function formatMonthLabel(month: string): string {
  const [y = "", m = ""] = month.split("-");
  return `${y}年${Number(m)}月`;
}

export function monthOf(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function shiftMonth(month: string, n: number): string {
  const [y = 1970, m = 1] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** "3時間前" / "昨日" style relative label for an ISO instant. */
export function relativeLabel(iso: string): string {
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  const min = Math.floor(diff / 60000);
  if (min < 1) return "たった今";
  if (min < 60) return `${min}分前に保存`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}時間前に保存`;
  const day = Math.floor(hr / 24);
  if (day === 1) return "昨日に保存";
  if (day < 30) return `${day}日前に保存`;
  const d = new Date(iso);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}に保存`;
}

export function timeLabel(iso: string): string {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function yen(n: number): string {
  return `¥${n.toLocaleString("ja-JP")}`;
}

// ---------- shared UI bits ----------

/** Round avatar: always the pixel cockatiel mascot's head. */
export function Avatar({
  name,
  size = 40,
  variant = "normal",
}: {
  name: string;
  size?: number;
  variant?: BirdVariant;
}) {
  return (
    <div
      aria-label={name}
      className="rounded-full shrink-0 overflow-hidden select-none ring-1 ring-[var(--border)]"
      style={{ width: size, height: size }}
    >
      <CockatielAvatarSVG size={size} variant={variant} />
    </div>
  );
}

export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-[520px] max-h-[88vh] overflow-y-auto rounded-t-[20px] sm:rounded-[14px] bg-[var(--surface)] pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b border-[var(--border)] bg-[var(--surface)]">
          <h2 className="text-[17px] font-bold text-[var(--text-strong)]">
            {title}
          </h2>
          <button
            type="button"
            aria-label="閉じる"
            onClick={onClose}
            className="w-9 h-9 -mr-2 flex items-center justify-center rounded-full text-[var(--dim)]"
          >
            <X size={20} />
          </button>
        </div>
        <div className="px-5 pt-4 pb-6">{children}</div>
      </div>
    </div>
  );
}

export const inputCls =
  "w-full rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-2 text-[15px] text-[var(--text-strong)] outline-none focus:border-[var(--accent)]";

export const labelCls =
  "block text-[13px] font-semibold text-[var(--dim)] mb-1.5 mt-4 first:mt-0";

export function PrimaryButton({
  children,
  onClick,
  disabled,
  color,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  color?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-50 mt-4"
      style={{ background: color ?? "var(--accent)" }}
    >
      {children}
    </button>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-xs text-red-500 mt-2">
      {message}
    </p>
  );
}

/** Read a picked image file into the upload shape the actions expect. */
export async function fileToUpload(
  file: File,
): Promise<{ dataBase64: string; mimeType: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(file);
  });
  return { dataBase64: dataUrl.split(",")[1] ?? "", mimeType: file.type || "image/png" };
}
