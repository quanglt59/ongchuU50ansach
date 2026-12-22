"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Sheet from "./Sheet";
import { InvoiceBody, PaidBadge } from "./Invoice";
import { formatVND } from "@/lib/format";
import { backend } from "@/lib/pos/backend";
import { formatTime } from "@/lib/pos/time";
import type { SaleDoc } from "@/lib/pos/types";

// Danh sách hóa đơn hôm nay (đã ghi xong), mới nhất trước, tối đa 50. Chạm để mở hóa đơn.
export default function InvoicesSheet({ onClose }: { onClose: () => void }) {
  const [sales, setSales] = useState<SaleDoc[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(
    () =>
      backend.subscribeTodaySales(
        (list) => {
          setSales(list);
          setError(null);
        },
        (err) => {
          console.error("Không đọc được danh sách hóa đơn:", err);
          const denied = (err as { code?: string })?.code === "permission-denied";
          setError(
            denied
              ? "Tài khoản chưa có quyền xem hóa đơn. Hãy báo chủ cửa hàng."
              : "Không tải được danh sách hóa đơn. Kiểm tra mạng."
          );
        }
      ),
    []
  );

  const open = openId ? sales?.find((s) => s.id === openId) : undefined;

  return (
    <Sheet onClose={onClose} className="h-[94dvh]">
      <div className="flex shrink-0 items-center gap-2 px-3 pb-2">
        {open ? (
          <button
            aria-label="Quay lại danh sách"
            onClick={() => setOpenId(null)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-brand-700 active:bg-brand-100"
          >
            <ChevronLeft size={26} />
          </button>
        ) : (
          <span className="w-1" />
        )}
        <h2 className="text-2xl font-extrabold text-brand-800">
          {open ? `Hóa đơn #${open.saleId}` : "Hóa đơn hôm nay"}
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
        {open ? (
          <InvoiceBody doc={open} />
        ) : error ? (
          <p className="rounded-2xl bg-red-50 p-4 text-base font-semibold text-red-700">{error}</p>
        ) : sales === null ? (
          <p className="py-10 text-center text-brand-500">Đang tải hóa đơn...</p>
        ) : sales.length === 0 ? (
          <p className="py-10 text-center text-brand-500">Hôm nay chưa có hóa đơn nào.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {sales.map((s) => {
              const when = s.doneAtMs ?? s.createdAtMs;
              return (
                <li key={s.id}>
                  <button
                    onClick={() => setOpenId(s.id)}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-left ring-1 ring-brand-100 transition active:bg-brand-50"
                  >
                    <span className="min-w-0">
                      <span className="block text-base font-extrabold text-brand-800">
                        #{s.saleId}
                        {when && <span className="ml-2 text-sm font-semibold text-brand-500">{formatTime(when)}</span>}
                      </span>
                      <span className="mt-1 flex items-center gap-2">
                        <PaidBadge paid={s.paid} />
                        {s.customer && <span className="truncate text-sm text-brand-500">{s.customer}</span>}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      <span className="text-lg font-extrabold tabular-nums text-brand-800">{formatVND(s.total)}</span>
                      <ChevronRight size={20} className="text-brand-300" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
