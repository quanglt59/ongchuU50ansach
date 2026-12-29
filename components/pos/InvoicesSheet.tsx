"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Sheet from "./Sheet";
import { InvoiceBody, PaidBadge } from "./Invoice";
import { formatVND } from "@/lib/format";
import { backend } from "@/lib/pos/backend";
import { formatDayMonth, formatTime, startOfTodayMs } from "@/lib/pos/time";
import type { SaleDoc } from "@/lib/pos/types";

type Tab = "today" | "unpaid";

function describeError(err: unknown): string {
  console.error("Không đọc được danh sách hóa đơn:", err);
  const denied = (err as { code?: string })?.code === "permission-denied";
  return denied
    ? "Tài khoản chưa có quyền xem hóa đơn. Hãy báo chủ cửa hàng."
    : "Không tải được danh sách hóa đơn. Kiểm tra mạng.";
}

// Hóa đơn: tab "Hôm nay" (đã ghi xong, mới nhất trước, tối đa 50) và tab "Chưa thanh toán"
// (mọi ngày). Chạm để mở hóa đơn; có nút quay lại danh sách.
export default function InvoicesSheet({ onClose, onReenter }: { onClose: () => void; onReenter: (doc: SaleDoc) => void }) {
  const [tab, setTab] = useState<Tab>("today");
  const [today, setToday] = useState<SaleDoc[] | null>(null);
  const [unpaid, setUnpaid] = useState<SaleDoc[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [live, setLive] = useState<SaleDoc | null>(null);

  // Nghe cả hai danh sách ngay khi mở để số đơn chưa thanh toán luôn đúng.
  useEffect(() => {
    const onErr = (err: unknown) => setError(describeError(err));
    const offToday = backend.subscribeTodaySales((list) => {
      setToday(list);
      setError(null);
    }, onErr);
    const offUnpaid = backend.subscribeUnpaidSales((list) => {
      setUnpaid(list);
      setError(null);
    }, onErr);
    return () => {
      offToday();
      offUnpaid();
    };
  }, []);

  // Hóa đơn đang mở: nghe trực tiếp để khi chuyển sang "đã thanh toán" vẫn hiện đúng
  // dù đơn đã biến mất khỏi tab "Chưa thanh toán".
  useEffect(() => {
    if (!openId) return;
    return backend.subscribeSale(
      openId,
      (snap) => {
        if (snap.status === "done" && snap.receipt) setLive(snap.receipt);
      },
      () => {
        // Không nghe được thì dùng bản trong danh sách.
      }
    );
  }, [openId]);

  const fromList = openId ? [...(today ?? []), ...(unpaid ?? [])].find((s) => s.id === openId) : undefined;
  const open = openId ? (live && live.id === openId ? live : fromList) : undefined;

  const list = tab === "today" ? today : unpaid;
  const unpaidCount = unpaid?.length ?? 0;
  const dayStart = startOfTodayMs();

  function openInvoice(id: string) {
    setLive(null);
    setOpenId(id);
  }

  function back() {
    setOpenId(null);
    setLive(null);
  }

  return (
    <Sheet onClose={onClose} className="h-[94dvh]">
      <div className="flex shrink-0 items-center gap-2 px-3 pb-2">
        {open ? (
          <button
            onClick={back}
            className="flex h-11 items-center gap-1 rounded-full bg-brand-100 py-0 pl-2 pr-4 text-base font-bold text-brand-800 active:bg-brand-200"
          >
            <ChevronLeft size={22} />
            Danh sách
          </button>
        ) : (
          <span className="w-1" />
        )}
        <h2 className="text-2xl font-extrabold text-brand-800">{open ? `HĐ #${open.saleId}` : "Hóa đơn"}</h2>
      </div>

      {!open && (
        <div className="mx-3 mb-2 grid shrink-0 grid-cols-2 gap-1 rounded-2xl bg-brand-100 p-1" role="tablist">
          {(
            [
              ["today", "Hôm nay"],
              ["unpaid", unpaidCount > 0 ? `Chưa thanh toán (${unpaidCount})` : "Chưa thanh toán"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`h-11 rounded-xl text-[15px] font-bold transition ${
                tab === key
                  ? key === "unpaid"
                    ? "bg-amber-500 text-white shadow-sm"
                    : "bg-white text-brand-800 shadow-sm"
                  : "text-brand-600"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
        {open ? (
          <InvoiceBody doc={open} onReenter={onReenter} />
        ) : error ? (
          <p className="rounded-2xl bg-red-50 p-4 text-base font-semibold text-red-700">{error}</p>
        ) : list === null ? (
          <p className="py-10 text-center text-brand-500">Đang tải hóa đơn...</p>
        ) : list.length === 0 ? (
          <p className="py-10 text-center text-brand-500">
            {tab === "today" ? "Hôm nay chưa có hóa đơn nào." : "Không còn hóa đơn nào chưa thanh toán."}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {list.map((s) => {
              const when = s.doneAtMs ?? s.createdAtMs;
              const olderDay = when != null && when < dayStart;
              return (
                <li key={s.id}>
                  <button
                    onClick={() => openInvoice(s.id)}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-left ring-1 ring-brand-100 transition active:bg-brand-50"
                  >
                    <span className="min-w-0">
                      <span className="block text-base font-extrabold text-brand-800">
                        #{s.saleId}
                        {when && (
                          <span className="ml-2 text-sm font-semibold text-brand-500">
                            {olderDay ? `${formatDayMonth(when)} ` : ""}
                            {formatTime(when)}
                          </span>
                        )}
                      </span>
                      <span className="mt-1 flex items-center gap-2">
                        <PaidBadge paid={s.paid} cancelled={s.cancelled} />
                        {s.customer && <span className="truncate text-sm text-brand-500">{s.customer}</span>}
                      </span>
                      {s.phone && <span className="mt-0.5 block text-sm text-brand-500">{s.phone}</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      <span className={`text-lg font-extrabold tabular-nums ${s.cancelled ? "text-brand-400 line-through" : "text-brand-800"}`}>
                        {formatVND(s.total)}
                      </span>
                      <ChevronRight size={20} className="text-brand-300" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {open && (
        <div className="shrink-0 border-t border-brand-100 bg-cream-50 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            onClick={back}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand-700 text-lg font-extrabold text-white active:bg-brand-800"
          >
            <ChevronLeft size={22} />
            Quay lại danh sách
          </button>
        </div>
      )}
    </Sheet>
  );
}
