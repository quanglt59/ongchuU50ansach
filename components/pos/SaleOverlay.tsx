"use client";

import { AlertTriangle, CheckCircle2, LoaderCircle, WifiOff } from "lucide-react";
import { InvoiceBody } from "./Invoice";
import type { SaleDoc } from "@/lib/pos/types";

export type SaleView =
  | { phase: "sending"; acked: boolean; waitedSeconds: number; online: boolean }
  | { phase: "done"; doc: SaleDoc }
  | { phase: "error"; message: string };

// Màn hình toàn trang cho các bước sau khi bấm "Chốt đơn": đang ghi, hóa đơn, lỗi.
export default function SaleOverlay({
  view,
  onNewSale,
  onReenter,
  onBackToCart,
}: {
  view: SaleView;
  onNewSale: () => void;
  onReenter: (doc: SaleDoc) => void;
  onBackToCart: () => void;
}) {
  return (
    <div className="pos-fade fixed inset-0 z-[60] flex flex-col bg-cream-100 pb-[max(env(safe-area-inset-bottom),16px)] pt-[max(env(safe-area-inset-top),16px)]">
      {view.phase === "sending" && <Sending view={view} />}
      {view.phase === "done" && <Done view={view} onNewSale={onNewSale} onReenter={onReenter} />}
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
  onReenter,
}: {
  view: Extract<SaleView, { phase: "done" }>;
  onNewSale: () => void;
  onReenter: (doc: SaleDoc) => void;
}) {
  return (
    <>
      <div className="flex shrink-0 items-center justify-center gap-2 px-6 pb-1 pt-1">
        <CheckCircle2 size={28} className="text-brand-600" />
        <h2 className="text-xl font-extrabold text-brand-800">Đã ghi đơn</h2>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-3 pt-2">
        <InvoiceBody doc={view.doc} onReenter={onReenter} />
      </div>

      <div className="shrink-0 px-4 pt-2">
        <button
          onClick={onNewSale}
          className="h-16 w-full rounded-2xl bg-brand-700 text-xl font-extrabold text-cream-50 shadow-md active:scale-[0.99] active:bg-brand-800"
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
