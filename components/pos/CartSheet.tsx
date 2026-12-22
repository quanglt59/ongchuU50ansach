"use client";

import { useRef, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import Sheet from "./Sheet";
import { formatVND } from "@/lib/format";
import { formatQty, lineKey } from "@/lib/pos/qty";
import type { LineView } from "@/lib/pos/types";

interface Props {
  views: LineView[];
  total: number;
  customer: string;
  phone: string;
  paid: boolean;
  debt: boolean;
  recentCustomers: string[];
  /** Lý do chưa thể chốt đơn; chuỗi rỗng nếu được phép. */
  hint: string;
  onClose: () => void;
  onEditQty: (key: string) => void;
  onEditPrice: (key: string) => void;
  onStep: (key: string, direction: 1 | -1) => void;
  onRemove: (key: string) => void;
  onClear: () => void;
  onCustomer: (value: string) => void;
  onPhone: (value: string) => void;
  onPaid: (value: boolean) => void;
  onDebt: (value: boolean) => void;
  onSubmit: () => void;
}

export default function CartSheet(props: Props) {
  const { views, total, customer, paid, debt, hint } = props;
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <Sheet onClose={props.onClose} className="h-[94dvh]">
      <div className="flex shrink-0 items-center justify-between px-4 pb-2">
        <h2 className="text-2xl font-extrabold text-brand-800">
          Giỏ hàng <span className="text-base font-semibold text-brand-400">({views.length} món)</span>
        </h2>
        <button
          onClick={() => {
            if (confirmClear) props.onClear();
            else {
              setConfirmClear(true);
              setTimeout(() => setConfirmClear(false), 3000);
            }
          }}
          className={`h-10 rounded-full px-4 text-sm font-bold transition ${
            confirmClear ? "bg-red-600 text-white" : "text-red-600 active:bg-red-50"
          }`}
        >
          {confirmClear ? "Chạm lần nữa để xóa hết" : "Xóa hết"}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
        <ul className="flex flex-col gap-2.5">
          {views.map((v) => (
            <li key={lineKey(v.line.productId, v.line.unit)}>
              <SwipeRow onDelete={() => props.onRemove(lineKey(v.line.productId, v.line.unit))}>
                <CartLineRow view={v} {...props} />
              </SwipeRow>
            </li>
          ))}
        </ul>
        <p className="mt-2 px-1 text-center text-xs text-brand-400">Vuốt món sang trái để xóa</p>

        <div className="mt-4 rounded-2xl bg-white p-3.5 ring-1 ring-brand-100">
          <SwitchRow
            title="Khách đã thanh toán"
            note={paid ? "Khách trả tiền ngay lúc này" : "Tắt: tạo hóa đơn trước, khách trả sau"}
            on={paid}
            color="bg-brand-600"
            onChange={props.onPaid}
          />
          <div className="my-3 border-t border-brand-100" />
          <SwitchRow
            title="Ghi nợ"
            note="Nợ lâu dài, cần có tên khách"
            on={debt}
            color="bg-amber-500"
            onChange={props.onDebt}
          />
          <input
            value={customer}
            onChange={(e) => props.onCustomer(e.target.value)}
            list="pos-customers"
            placeholder={debt ? "Tên khách (bắt buộc khi ghi nợ)" : "Tên khách (bỏ trống sẽ tự đặt tên)"}
            autoComplete="off"
            enterKeyHint="done"
            maxLength={80}
            className={`mt-3 h-12 w-full rounded-xl border bg-cream-50 px-3 text-base outline-none focus:border-brand-500 ${
              debt && !customer.trim() ? "border-amber-500" : "border-brand-200"
            }`}
          />
          <input
            type="tel"
            inputMode="tel"
            value={props.phone}
            onChange={(e) => props.onPhone(e.target.value.replace(/[^\d+\s.-]/g, ""))}
            placeholder="Số điện thoại (không bắt buộc)"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={15}
            className="mt-2.5 h-12 w-full rounded-xl border border-brand-200 bg-cream-50 px-3 text-base outline-none focus:border-brand-500"
          />
          <datalist id="pos-customers">
            {props.recentCustomers.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
      </div>

      <div className="shrink-0 border-t border-brand-100 px-4 pt-3">
        <div className="flex items-end justify-between">
          <span className="pb-1.5 text-base font-semibold text-brand-600">Tổng cộng</span>
          <span className="text-4xl font-black tabular-nums text-brand-800">{formatVND(total)}</span>
        </div>
        {hint && <p className="mt-1 text-right text-sm font-semibold text-amber-700">{hint}</p>}
        <button
          disabled={Boolean(hint) || views.length === 0}
          onClick={props.onSubmit}
          className="mt-2 h-16 w-full rounded-2xl bg-brand-700 text-xl font-extrabold text-cream-50 shadow-md transition active:scale-[0.99] active:bg-brand-800 disabled:bg-brand-200 disabled:text-brand-400 disabled:shadow-none"
        >
          {debt ? "Chốt đơn ghi nợ" : paid ? "Chốt đơn đã thanh toán" : "Chốt đơn"}
        </button>
      </div>
    </Sheet>
  );
}

function CartLineRow({ view: v, ...p }: { view: LineView } & Props) {
  const id = lineKey(v.line.productId, v.line.unit);
  return (
    <div className="bg-white px-3.5 py-3">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 flex-1 text-base font-bold leading-snug text-brand-800">{v.name}</p>
        <p className="shrink-0 text-lg font-extrabold tabular-nums text-brand-800">{formatVND(v.amount)}</p>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex items-center rounded-full bg-brand-100">
          <button
            aria-label="Giảm số lượng"
            onClick={() => p.onStep(id, -1)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-brand-700 active:bg-brand-200"
          >
            <Minus size={20} />
          </button>
          <button
            aria-label="Nhập số lượng"
            onClick={() => p.onEditQty(id)}
            className="h-11 min-w-[76px] px-1 text-base font-extrabold tabular-nums text-brand-800"
          >
            {formatQty(v.line.qty, v.unit)}
          </button>
          <button
            aria-label="Tăng số lượng"
            onClick={() => p.onStep(id, 1)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-brand-700 active:bg-brand-200"
          >
            <Plus size={20} />
          </button>
        </div>

        <button
          aria-label="Sửa giá"
          onClick={() => p.onEditPrice(id)}
          className={`h-11 rounded-full border px-3.5 text-sm font-bold tabular-nums transition active:scale-95 ${
            v.overridden ? "border-amber-500 bg-amber-50 text-amber-800" : "border-brand-200 text-brand-700"
          }`}
        >
          {formatVND(v.price)}/{v.unit}
          {v.overridden && <span className="ml-1 text-xs font-semibold">· đã sửa</span>}
        </button>
      </div>

      {v.missing && (
        <p className="mt-1.5 text-xs font-semibold text-red-600">Mặt hàng này vừa hết hoặc không còn bán, hãy xóa khỏi giỏ.</p>
      )}
    </div>
  );
}

function SwitchRow({
  title,
  note,
  on,
  color,
  onChange,
}: {
  title: string;
  note: string;
  on: boolean;
  color: string;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-base font-bold text-brand-800">{title}</p>
        <p className="text-xs text-brand-500">{note}</p>
      </div>
      <button
        role="switch"
        aria-checked={on}
        aria-label={title}
        onClick={() => onChange(!on)}
        className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors ${on ? color : "bg-brand-200"}`}
      >
        <span className={`absolute top-0.5 h-7 w-7 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </div>
  );
}

// Vuốt sang trái để lộ nút Xóa. Chỉ bắt cử chỉ ngang, cuộn dọc vẫn dùng bình thường.
function SwipeRow({ children, onDelete }: { children: React.ReactNode; onDelete: () => void }) {
  const OPEN = -92;
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const gesture = useRef<{ x: number; y: number; base: number; horizontal: boolean | null } | null>(null);

  return (
    <div className="relative overflow-hidden rounded-2xl ring-1 ring-brand-100">
      <button
        aria-label="Xóa món"
        onClick={onDelete}
        className="absolute inset-y-0 right-0 flex w-[92px] flex-col items-center justify-center gap-1 bg-red-600 text-sm font-bold text-white"
      >
        <Trash2 size={22} />
        Xóa
      </button>
      <div
        className="relative touch-pan-y bg-white"
        style={{ transform: `translateX(${dx}px)`, transition: dragging ? "none" : "transform 0.2s ease-out" }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          gesture.current = { x: t.clientX, y: t.clientY, base: dx, horizontal: null };
        }}
        onTouchMove={(e) => {
          const g = gesture.current;
          if (!g) return;
          const t = e.touches[0];
          const mx = t.clientX - g.x;
          const my = t.clientY - g.y;
          if (g.horizontal === null) {
            if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
            g.horizontal = Math.abs(mx) > Math.abs(my);
            setDragging(g.horizontal);
          }
          if (g.horizontal) setDx(Math.max(-140, Math.min(0, g.base + mx)));
        }}
        onTouchEnd={() => {
          gesture.current = null;
          setDragging(false);
          setDx((d) => (d < -46 ? OPEN : 0));
        }}
      >
        {children}
      </div>
    </div>
  );
}
