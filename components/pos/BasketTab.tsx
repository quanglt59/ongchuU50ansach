"use client";

import { Gift, Pencil, Plus } from "lucide-react";
import { formatVND } from "@/lib/format";
import { defaultPrice, lineAmount } from "@/lib/pos/qty";
import type { BasketTemplate, PosProduct } from "@/lib/pos/types";

// Tab "Giỏ quà": các mẫu giỏ đã lưu. Chạm một giỏ để thêm cả giỏ vào đơn.
export default function BasketTab({
  baskets,
  byId,
  onSell,
  onEdit,
  onCreate,
}: {
  baskets: BasketTemplate[] | null;
  byId: Map<string, PosProduct>;
  onSell: (b: BasketTemplate) => void;
  onEdit: (b: BasketTemplate) => void;
  onCreate: () => void;
}) {
  return (
    <div>
      <button
        onClick={onCreate}
        className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand-300 bg-cream-50 text-base font-extrabold text-brand-700 active:bg-brand-50"
      >
        <Plus size={22} />
        Tạo giỏ quà mới
      </button>

      {baskets === null ? (
        <p className="py-10 text-center text-brand-500">Đang tải giỏ quà...</p>
      ) : baskets.length === 0 ? (
        <p className="py-10 text-center text-brand-500">Chưa có giỏ quà nào. Bấm «Tạo giỏ quà mới» để lưu mẫu đầu tiên.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2.5">
          {baskets.map((b) => {
            const price = b.items.reduce((sum, it) => {
              const p = byId.get(it.productId);
              return sum + (p ? lineAmount(it.qty, defaultPrice(p, it.unit)) : 0);
            }, 0);
            const names = b.items.map((i) => i.name);
            return (
              <li key={b.id} className="flex items-stretch gap-2">
                <button
                  onClick={() => onSell(b)}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl bg-cream-50 p-3.5 text-left shadow-sm ring-2 ring-gold-500/50 transition active:scale-[0.98] active:bg-brand-50"
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gold-500/20 text-gold-500">
                    <Gift size={26} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 block text-base font-extrabold leading-snug text-brand-800">{b.name}</span>
                    <span className="block truncate text-xs text-brand-500">
                      {names.slice(0, 3).join(", ")}
                      {names.length > 3 ? ` +${names.length - 3} món` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-base font-black tabular-nums text-brand-800">{formatVND(price)}</span>
                    <span className="block text-[11px] font-semibold text-brand-500">giá lẻ cộng lại</span>
                  </span>
                </button>
                <button
                  aria-label={`Sửa giỏ ${b.name}`}
                  onClick={() => onEdit(b)}
                  className="flex w-12 shrink-0 items-center justify-center rounded-2xl bg-cream-50 text-brand-600 ring-1 ring-brand-100 active:bg-brand-100"
                >
                  <Pencil size={20} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
