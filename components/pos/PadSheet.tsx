"use client";

import { useState } from "react";
import { Delete } from "lucide-react";
import Sheet from "./Sheet";
import { formatVND } from "@/lib/format";
import { formatNum, lineAmount, roundQty, unitKind, type Preset } from "@/lib/pos/qty";

/** Một lựa chọn đơn vị trong bảng (hàng đóng thùng: "Thùng" và "Chai lẻ"). */
export interface UnitTab {
  unit: string;
  label: string;
  presets: Preset[];
  unitPrice: number;
  /** Dòng ghi chú dưới tab, ví dụ "1 thùng = 12 chai". */
  hint?: string;
}

interface Props {
  title: string;
  subtitle?: string;
  /** qty: số lượng theo đơn vị của dòng; money: số tiền (đồng). */
  mode: "qty" | "money";
  unit?: string;
  /** Giá một đơn vị, dùng để hiện thành tiền tạm tính khi nhập số lượng. */
  unitPrice?: number;
  /** Chạm vào gợi ý là xác nhận ngay. */
  presets?: Preset[];
  /** Nếu có, bảng hiện các tab đơn vị và bỏ qua unit, unitPrice, presets ở trên. */
  unitTabs?: UnitTab[];
  initial?: number;
  confirmLabel: string;
  /** Trả về số lượng (hoặc số tiền) và đơn vị đang chọn. */
  onConfirm: (value: number, unit: string) => void;
  onClose: () => void;
  extra?: { label: string; onClick: () => void };
}

function initialText(mode: Props["mode"], unit: string, initial?: number): string {
  if (initial === undefined || initial <= 0) return "";
  if (mode === "money") return String(Math.round(initial));
  const kind = unitKind(unit);
  if (kind === "weight") return String(Math.round(initial * 1000));
  if (kind === "gram") return String(Math.round(initial));
  return formatNum(initial).replace(/\./g, "");
}

function columnsFor(n: number): number {
  if (n <= 4) return Math.max(n, 1);
  if (n === 6 || n === 9) return 3;
  if (n === 7 || n === 8) return 4;
  return Math.ceil(n / 2);
}

export default function PadSheet({
  title,
  subtitle,
  mode,
  unit: unitProp = "",
  unitPrice: unitPriceProp,
  presets: presetsProp,
  unitTabs,
  initial,
  confirmLabel,
  onConfirm,
  onClose,
  extra,
}: Props) {
  const [tabIdx, setTabIdx] = useState(0);
  const tab = unitTabs?.[tabIdx];
  const unit = tab ? tab.unit : unitProp;
  const unitPrice = tab ? tab.unitPrice : unitPriceProp;
  const presets = tab ? tab.presets : presetsProp;

  const kind = mode === "money" ? "money" : unitKind(unit);
  // Hàng tính theo kg: gõ bằng gam (700 = 0,7 kg) hoặc đổi sang kg để gõ số lẻ.
  const [weightUnit, setWeightUnit] = useState<"g" | "kg">("g");
  const [text, setText] = useState(() => initialText(mode, unit, initial));
  // Giá trị điền sẵn: phím số đầu tiên sẽ thay thế nó (như máy tính), không nối vào sau.
  const [fresh, setFresh] = useState(() => initialText(mode, unit, initial) !== "");

  const canComma = kind === "decimal" || (kind === "weight" && weightUnit === "kg");

  function parse(): number {
    if (!text) return 0;
    if (kind === "money" || kind === "gram") return Number(text);
    if (kind === "weight" && weightUnit === "g") return roundQty(Number(text) / 1000);
    return roundQty(Number(text.replace(",", ".")));
  }
  const value = parse();

  function press(key: string) {
    const replacing = fresh && key !== "back";
    setFresh(false);
    setText((prev) => {
      const t = replacing ? "" : prev;
      if (key === "back") return t.slice(0, -1);
      if (key === ",") {
        if (!canComma || t.includes(",")) return t;
        return t === "" ? "0," : t + ",";
      }
      if (key === "000") return t === "" || t === "0" || t.length + 3 > 9 ? t : t + "000";
      const [whole, decimals = ""] = t.split(",");
      if (t.includes(",")) return decimals.length >= 3 ? t : t + key;
      if (whole === "0") return key;
      return whole.length >= (kind === "money" ? 9 : 6) ? t : t + key;
    });
  }

  function switchWeightUnit(next: "g" | "kg") {
    if (next === weightUnit) return;
    setWeightUnit(next);
    setFresh(false);
    setText("");
  }

  function switchTab(i: number) {
    if (i === tabIdx) return;
    setTabIdx(i);
    setWeightUnit("g");
    setFresh(false);
    setText("");
  }

  const display =
    kind === "money"
      ? formatVND(Number(text || 0))
      : `${text ? text.replace(/^(\d+)/, (m) => Number(m).toLocaleString("vi-VN")) : "0"} ${
          kind === "weight" ? weightUnit : unit
        }`;

  const bottomLeft = kind === "money" ? "000" : canComma ? "," : "";

  return (
    <Sheet onClose={onClose}>
      <div className="flex-1 overflow-y-auto px-4 pb-2">
        <h2 className="text-xl font-extrabold leading-tight text-brand-800">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-brand-500">{subtitle}</p>}

        {unitTabs && unitTabs.length > 1 && (
          <div className="mt-3 [@media(max-height:720px)]:mt-2">
            <div className="grid gap-1 rounded-xl bg-brand-100 p-1" style={{ gridTemplateColumns: `repeat(${unitTabs.length}, 1fr)` }} role="tablist">
              {unitTabs.map((t, i) => (
                <button
                  key={t.unit}
                  role="tab"
                  aria-selected={tabIdx === i}
                  onClick={() => switchTab(i)}
                  className={`h-11 [@media(max-height:720px)]:h-10 rounded-lg text-base font-extrabold transition ${
                    tabIdx === i ? "bg-white text-brand-800 shadow-sm" : "text-brand-500"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {tab?.hint && <p className="mt-1.5 [@media(max-height:720px)]:mt-1 text-center text-sm font-semibold text-brand-600">{tab.hint}</p>}
          </div>
        )}

        {presets && (
          <div className="mt-3 [@media(max-height:720px)]:mt-2 [@media(max-height:720px)]:gap-1.5 grid gap-2" style={{ gridTemplateColumns: `repeat(${columnsFor(presets.length)}, 1fr)` }}>
            {presets.map((p) => (
              <button
                key={p.label}
                onClick={() => onConfirm(p.value, unit)}
                className="h-[52px] rounded-2xl bg-brand-100 text-base font-extrabold text-brand-800 transition active:scale-95 active:bg-brand-200 [@media(max-height:720px)]:h-10"
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        {kind === "weight" && (
          <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-brand-100 p-1" role="tablist">
            {(["g", "kg"] as const).map((u) => (
              <button
                key={u}
                role="tab"
                aria-selected={weightUnit === u}
                onClick={() => switchWeightUnit(u)}
                className={`h-11 rounded-lg text-sm font-bold transition [@media(max-height:720px)]:h-9 ${
                  weightUnit === u ? "bg-white text-brand-800 shadow-sm" : "text-brand-500"
                }`}
              >
                {u === "g" ? "Nhập theo gam" : "Nhập theo kg"}
              </button>
            ))}
          </div>
        )}

        <div className="mt-3 [@media(max-height:720px)]:mt-2 rounded-2xl bg-white px-4 py-3 text-right ring-1 ring-brand-100 [@media(max-height:720px)]:py-1.5">
          <p className="truncate text-4xl font-black tabular-nums text-brand-800 [@media(max-height:720px)]:text-3xl">{display}</p>
          <p className="mt-0.5 min-h-5 text-sm text-brand-500">
            {mode === "qty" && kind === "weight" && weightUnit === "g" && value > 0 && `= ${formatNum(value)} kg`}
            {mode === "qty" && unitPrice !== undefined && value > 0 && (
              <span className="font-semibold text-brand-700">
                {kind === "weight" && weightUnit === "g" ? " · " : ""}Thành tiền {formatVND(lineAmount(value, unitPrice))}
              </span>
            )}
          </p>
        </div>

        <div className="mt-3 [@media(max-height:720px)]:mt-2 grid grid-cols-3 gap-2 [@media(max-height:720px)]:gap-1.5">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((k) => (
            <PadKey key={k} onPress={() => press(k)}>
              {k}
            </PadKey>
          ))}
          {bottomLeft ? <PadKey onPress={() => press(bottomLeft)}>{bottomLeft}</PadKey> : <div />}
          <PadKey onPress={() => press("0")}>0</PadKey>
          <PadKey onPress={() => press("back")} label="Xóa số cuối">
            <Delete size={26} />
          </PadKey>
        </div>

        {extra && (
          <button onClick={extra.onClick} className="mt-3 h-11 w-full rounded-xl text-sm font-bold text-brand-600 active:bg-brand-100">
            {extra.label}
          </button>
        )}
      </div>

      <div className="shrink-0 px-4 pt-2">
        <button
          disabled={value <= 0}
          onClick={() => onConfirm(value, unit)}
          className="h-14 w-full rounded-2xl bg-brand-700 text-lg font-extrabold text-cream-50 transition active:scale-[0.99] active:bg-brand-800 disabled:bg-brand-200 disabled:text-brand-400"
        >
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}

function PadKey({
  children,
  onPress,
  label,
}: {
  children: React.ReactNode;
  onPress: () => void;
  label?: string;
}) {
  return (
    <button
      aria-label={label}
      onClick={onPress}
      className="flex h-[52px] items-center justify-center rounded-2xl bg-white text-2xl font-bold text-brand-800 ring-1 ring-brand-100 transition active:scale-95 active:bg-brand-100 [@media(max-height:720px)]:h-10"
    >
      {children}
    </button>
  );
}
