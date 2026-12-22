"use client";

import { AlertTriangle, CheckCircle2, LoaderCircle, WifiOff } from "lucide-react";
import { formatVND } from "@/lib/format";
import { formatQty } from "@/lib/pos/qty";
import type { Receipt } from "@/lib/pos/types";

export type SaleView =
  | { phase: "sending"; acked: boolean; waitedSeconds: number; online: boolean }
  | { phase: "done"; receipt: Receipt; customer: string | null; debt: boolean }
  | { phase: "error"; message: string };

// Màn hình toàn trang cho các bước sau khi bấm "Chốt đơn": đang ghi, biên lai, lỗi.
export default function SaleOverlay({
  view,
  onNewSale,
  onBackToCart,
}: {
  view: SaleView;
  onNewSale: () => void;
  onBackToCart: () => void;
}) {
  return (
    <div className="pos-fade fixed inset-0 z-[60] flex flex-col bg-cream-100 pb-[max(env(safe-area-inset-bottom),16px)] pt-[max(env(safe-area-inset-top),16px)]">
      {view.phase === "sending" && <Sending view={view} />}
      {view.phase === "done" && <Done view={view} onNewSale={onNewSale} />}
      {view.phase === "error" && <Failed message={view.message} onBack={onBackToCart} />}
    </div>
  );
}

function Sending({ view }: { view: Extract<SaleView, { phase: "sending" }> }) {
  const slow = view.acked && view.waitedSeconds >= 30;
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
      <LoaderCircle size={64} className="animate-spin text-brand-600" />
      <h2 className="mt-6 text-3xl font-extrabold text-brand-800">Đang ghi đơn...</h2>
      <p className="mt-3 text-lg text-brand-600">
        {!view.online
          ? "Đang mất mạng. Đơn sẽ tự gửi khi có mạng trở lại."
          : view.acked
            ? "Đã gửi đơn, đang chờ bot ghi vào sổ."
            : "Đang gửi đơn lên máy chủ."}
      </p>
      {!view.online && <WifiOff size={28} className="mt-3 text-amber-600" />}
      <p className="mt-6 rounded-2xl bg-amber-100 px-4 py-3 text-base font-semibold text-amber-900">
        {slow
          ? "Bot phản hồi chậm hơn bình thường. Đơn vẫn được giữ, vui lòng chờ thêm."
          : "Vui lòng không bấm lại và không tắt trang."}
      </p>
    </div>
  );
}

function Done({
  view,
  onNewSale,
}: {
  view: Extract<SaleView, { phase: "done" }>;
  onNewSale: () => void;
}) {
  const { receipt } = view;
  return (
    <>
      <div className="shrink-0 px-6 pt-4 text-center">
        <CheckCircle2 size={56} className="mx-auto text-brand-600" />
        <h2 className="mt-2 text-3xl font-extrabold text-brand-800">Đã ghi đơn</h2>
        <p className="mt-1 text-sm text-brand-500">
          Mã đơn <span className="font-bold text-brand-700">{receipt.saleId}</span>
        </p>
        {view.debt && (
          <p className="mx-auto mt-2 w-fit rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-900">
            Ghi nợ: {view.customer}
          </p>
        )}
        {!view.debt && view.customer && <p className="mt-1 text-sm text-brand-500">Khách: {view.customer}</p>}
      </div>

      <div className="mx-4 mt-4 flex-1 overflow-y-auto rounded-3xl bg-white p-4 ring-1 ring-brand-100">
        <ul className="divide-y divide-brand-100">
          {receipt.lines.map((l, i) => (
            <li key={i} className="flex items-start justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="font-bold text-brand-800">{l.name}</p>
                <p className="text-sm tabular-nums text-brand-500">
                  {formatQty(l.qty, l.unit)} × {formatVND(l.price)}
                </p>
              </div>
              <p className="shrink-0 font-bold tabular-nums text-brand-800">{formatVND(l.amount)}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="shrink-0 px-4 pt-3">
        <div className="flex items-end justify-between px-1">
          <span className="pb-1.5 text-base font-semibold text-brand-600">Tổng cộng</span>
          <span className="text-4xl font-black tabular-nums text-brand-800">{formatVND(receipt.total)}</span>
        </div>
        <button
          onClick={onNewSale}
          className="mt-3 h-16 w-full rounded-2xl bg-brand-700 text-xl font-extrabold text-cream-50 shadow-md active:scale-[0.99] active:bg-brand-800"
        >
          Đơn mới
        </button>
      </div>
    </>
  );
}

function Failed({ message, onBack }: { message: string; onBack: () => void }) {
  return (
    <>
      <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
        <AlertTriangle size={64} className="text-red-600" />
        <h2 className="mt-5 text-3xl font-extrabold text-brand-800">Chưa ghi được đơn</h2>
        <p className="mt-4 rounded-2xl bg-red-50 px-5 py-4 text-xl font-bold leading-snug text-red-700 ring-1 ring-red-200">
          {message}
        </p>
        <p className="mt-4 text-base text-brand-500">Giỏ hàng vẫn được giữ nguyên, bạn sửa lại rồi chốt đơn lần nữa.</p>
      </div>
      <div className="shrink-0 px-4">
        <button
          onClick={onBack}
          className="h-16 w-full rounded-2xl bg-brand-700 text-xl font-extrabold text-cream-50 shadow-md active:scale-[0.99] active:bg-brand-800"
        >
          Sửa lại giỏ hàng
        </button>
      </div>
    </>
  );
}
