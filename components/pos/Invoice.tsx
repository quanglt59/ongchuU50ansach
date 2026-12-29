"use client";

import { useEffect, useState } from "react";
import { Download, Gift, LoaderCircle } from "lucide-react";
import { formatVND } from "@/lib/format";
import { backend } from "@/lib/pos/backend";
import { shareOrDownloadInvoice } from "@/lib/pos/invoiceImage";
import { STORE_HOTLINE, STORE_LOGO, STORE_NAME } from "@/lib/pos/storeInfo";
import { formatDateTime } from "@/lib/pos/time";
import { STORE_ADDRESS } from "@/lib/store";
import type { ReceiptLine, SaleDoc } from "@/lib/pos/types";

export function PaidBadge({ paid, cancelled = false, className = "" }: { paid: boolean; cancelled?: boolean; className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
        cancelled ? "bg-red-100 text-red-700" : paid ? "bg-brand-100 text-brand-700" : "bg-amber-100 text-amber-800"
      } ${className}`}
    >
      {cancelled ? "Đã hủy" : paid ? "Đã thanh toán" : "Chưa thanh toán"}
    </span>
  );
}

/** Gom các dòng liên tiếp cùng một giỏ quà; hàng lẻ để riêng. */
function groupLines(lines: ReceiptLine[]): { basket?: ReceiptLine["basket"]; lines: ReceiptLine[] }[] {
  const out: { basket?: ReceiptLine["basket"]; lines: ReceiptLine[] }[] = [];
  for (const l of lines) {
    const last = out[out.length - 1];
    if (last && (last.basket?.key ?? "") === (l.basket?.key ?? "")) last.lines.push(l);
    else out.push({ basket: l.basket, lines: [l] });
  }
  return out;
}

function LineItem({ l }: { l: ReceiptLine }) {
  return (
    <>
      <p className="text-[15px] font-bold leading-snug text-brand-800">{l.name}</p>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="tabular-nums text-brand-500">
          {l.qtyText} × {formatVND(l.price)}
        </span>
        <span className="font-bold tabular-nums text-brand-800">{formatVND(l.amount)}</span>
      </div>
    </>
  );
}

/** Phiếu thanh toán kiểu siêu thị. */
export function InvoicePaper({ doc }: { doc: SaleDoc }) {
  const when = doc.doneAtMs ?? doc.createdAtMs;
  return (
    <div className="mx-auto w-full max-w-md rounded-3xl bg-white px-5 pb-5 pt-6 shadow-sm ring-1 ring-brand-100">
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={STORE_LOGO} alt="" className="mx-auto h-[72px] w-[72px] rounded-full object-cover shadow-sm" />
        <p className="mt-3 text-lg font-black uppercase leading-tight tracking-wide text-brand-800">{STORE_NAME}</p>
        <p className="mt-1 text-xs leading-snug text-brand-500">{STORE_ADDRESS}</p>
        <p className="mt-1 text-xs font-bold text-brand-700">{STORE_HOTLINE}</p>
      </div>

      <div className="my-3 border-t-2 border-dashed border-brand-200" />
      <p className="text-center text-base font-extrabold tracking-wide text-brand-800">HÓA ĐƠN BÁN HÀNG</p>
      <div className="mt-2 flex items-baseline justify-between gap-2 text-sm">
        <span className="font-extrabold text-brand-800">Số HĐ: #{doc.saleId}</span>
        {when && <span className="tabular-nums text-brand-500">{formatDateTime(when)}</span>}
      </div>
      {doc.customer && <p className="mt-1 text-sm font-semibold text-brand-700">Khách: {doc.customer}</p>}
      {doc.phone && <p className="text-sm font-semibold text-brand-700">SĐT: {doc.phone}</p>}
      <div className="my-3 border-t-2 border-dashed border-brand-200" />

      <ul className="flex flex-col gap-2.5">
        {groupLines(doc.lines).map((g, gi) =>
          g.basket ? (
            <li key={gi} className="rounded-xl bg-gold-500/10 p-2.5 ring-1 ring-gold-500/40">
              <p className="flex items-center gap-1.5 text-[15px] font-extrabold text-brand-800">
                <Gift size={16} className="shrink-0 text-gold-500" />
                {g.basket.name}
              </p>
              <ul className="mt-1.5 flex flex-col gap-2 pl-1">
                {g.lines.map((l, i) => (
                  <li key={i}>
                    <LineItem l={l} />
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex items-baseline justify-between border-t border-gold-500/30 pt-1.5 text-sm font-extrabold text-brand-800">
                <span>Giá giỏ</span>
                <span className="tabular-nums">{formatVND(g.lines.reduce((s, l) => s + l.amount, 0))}</span>
              </div>
            </li>
          ) : (
            g.lines.map((l, i) => (
              <li key={`${gi}-${i}`}>
                <LineItem l={l} />
              </li>
            ))
          )
        )}
      </ul>

      <div className="my-3 border-t-2 border-dashed border-brand-200" />
      <div className="flex items-baseline justify-between gap-2">
        <span className="whitespace-nowrap text-sm font-extrabold tracking-wide text-brand-800">TỔNG CỘNG</span>
        <span className="whitespace-nowrap text-[32px] font-black leading-none tabular-nums text-brand-800">
          {formatVND(doc.total)}
        </span>
      </div>

      <div className="mt-4 flex justify-center">
        <span
          className={`rounded-xl border-[3px] px-5 py-2 text-lg font-black tracking-wide ${
            doc.cancelled
              ? "border-red-600 text-red-700"
              : doc.paid
                ? "border-brand-600 text-brand-700"
                : "border-amber-600 text-amber-700"
          }`}
        >
          {doc.cancelled ? "ĐÃ HỦY" : doc.paid ? "ĐÃ THANH TOÁN" : "CHƯA THANH TOÁN"}
        </span>
      </div>
      {doc.cancelled && (
        <p className="mt-2 text-center text-sm font-semibold text-red-700">
          {doc.cancelReason ? `Lý do: ${doc.cancelReason}` : "Hóa đơn đã bị hủy"}
          {doc.refunded ? " · Đã thanh toán trước đó, cần hoàn tiền cho khách" : ""}
        </p>
      )}
      <p className="mt-3 text-center text-sm font-semibold text-brand-500">Cảm ơn quý khách!</p>
    </div>
  );
}

/** Phiếu + công tắc "Khách đã thanh toán" + nút tải ảnh. */
export function InvoiceBody({ doc, onReenter }: { doc: SaleDoc; onReenter?: (doc: SaleDoc) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <InvoicePaper doc={doc} />
      <div className="mx-auto flex w-full max-w-md flex-col gap-3">
        {!doc.cancelled && <PaidControl doc={doc} />}
        <SaveImageButton doc={doc} />
        {doc.cancelled && onReenter && (
          <button
            onClick={() => onReenter(doc)}
            className="h-12 w-full rounded-2xl bg-brand-700 text-base font-extrabold text-cream-50 active:bg-brand-800"
          >
            Nhập lại hóa đơn này
          </button>
        )}
        <CancelControl doc={doc} onReenter={onReenter} />
      </div>
    </div>
  );
}

const STAFF_CANCEL_WINDOW_MS = 30 * 60 * 1000;

// Hủy hóa đơn bấm nhầm: nhân viên hủy được trong 30 phút sau khi chốt (kèm lý do), quá hạn thì chỉ admin hủy.
function CancelControl({ doc, onReenter }: { doc: SaleDoc; onReenter?: (doc: SaleDoc) => void }) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const [reenterAfter, setReenterAfter] = useState(false);

  // Bot báo lỗi (cancelError) thì không còn "đang hủy": hiện lỗi và cho thử lại.
  const failed = doc.cancelRequested === true && !!doc.cancelError;
  const writing = !failed && (busy || doc.cancelRequested === true);

  // "Hủy và nhập lại": chờ bot xác nhận hủy xong rồi mới đưa các món vào giỏ.
  useEffect(() => {
    if (reenterAfter && doc.cancelled && onReenter) onReenter(doc);
  }, [reenterAfter, doc, onReenter]);

  useEffect(() => {
    if (!writing) return;
    const t = setTimeout(() => setSlow(true), 30000);
    return () => clearTimeout(t);
  }, [writing]);

  function start() {
    setError(null);
    if (doc.createdAtMs !== null && Date.now() - doc.createdAtMs > STAFF_CANCEL_WINDOW_MS) {
      setError("Đã quá 30 phút kể từ lúc chốt đơn, chỉ admin được hủy hóa đơn này.");
      return;
    }
    setAsking(true);
  }

  async function send(thenReenter = false, retryReason?: string) {
    const why = retryReason ?? reason;
    if (why.trim().length < 2) return;
    setAsking(false);
    setReenterAfter(thenReenter);
    setBusy(true);
    try {
      await backend.requestCancel(doc.id, why, retryReason !== undefined);
      setBusy(false);
    } catch (err) {
      console.error("Không gửi được yêu cầu hủy hóa đơn:", err);
      setBusy(false);
      const denied = (err as { code?: string })?.code === "permission-denied";
      setError(
        denied
          ? "Không hủy được: đã quá 30 phút hoặc hóa đơn đã được xử lý. Hãy nhờ admin hủy."
          : "Không gửi được yêu cầu. Kiểm tra mạng rồi thử lại."
      );
    }
  }

  // Giữ component này trong trang cho tới khi bước "nhập lại" chạy xong; hóa đơn đã hủy thì không hiện nút.
  if (doc.cancelled) return null;

  if (failed) {
    return (
      <div className="rounded-2xl bg-red-50 p-3.5">
        <p className="text-sm font-bold text-red-700">Chưa hủy được: {doc.cancelError}</p>
        <button
          onClick={() => send(false, doc.cancelReason || "Hủy lại hóa đơn")}
          className="mt-2.5 h-12 w-full rounded-xl bg-red-600 text-base font-extrabold text-white active:bg-red-700"
        >
          Thử hủy lại
        </button>
        {error && <p className="mt-2 text-center text-sm font-semibold text-red-700">{error}</p>}
      </div>
    );
  }

  if (writing) {
    return (
      <p className="flex items-center justify-center gap-2 rounded-2xl bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
        <LoaderCircle size={16} className="animate-spin" />
        {slow ? "Bot phản hồi chậm hơn bình thường, vui lòng chờ thêm." : "Đang hủy hóa đơn..."}
      </p>
    );
  }

  return (
    <>
      <button
        onClick={start}
        className="h-12 w-full rounded-2xl border-2 border-red-200 bg-white text-base font-bold text-red-600 active:bg-red-50"
      >
        Hủy hóa đơn này
      </button>
      {error && <p className="text-center text-sm font-semibold text-red-600">{error}</p>}

      {asking && (
        <div className="pos-fade fixed inset-0 z-[80] flex items-center justify-center bg-black/50 px-6" role="alertdialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-3xl bg-cream-50 p-5 shadow-2xl">
            <h3 className="text-xl font-extrabold text-brand-800">Hủy hóa đơn #{doc.saleId}</h3>
            <p className="mt-2 text-sm text-brand-700">
              Hóa đơn sẽ bị hủy, hàng được cộng lại vào kho và không tính vào tiền bán. Không hoàn tác được.
              {doc.paid ? " Khách đã trả tiền, nhớ hoàn tiền cho khách." : ""}
            </p>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={200}
              autoFocus
              placeholder="Lý do (ví dụ: bấm nhầm số lượng)"
              className="mt-3 h-12 w-full rounded-xl border border-brand-200 bg-white px-3 text-base outline-none focus:border-brand-500"
            />
            {onReenter && (
              <button
                onClick={() => send(true)}
                disabled={reason.trim().length < 2}
                className="mt-4 h-14 w-full rounded-2xl bg-brand-700 text-lg font-extrabold text-cream-50 disabled:opacity-40 active:bg-brand-800"
              >
                Hủy và nhập lại
              </button>
            )}
            <div className={`${onReenter ? "mt-2" : "mt-4"} grid grid-cols-2 gap-3`}>
              <button
                onClick={() => setAsking(false)}
                className="h-14 rounded-2xl bg-brand-100 text-lg font-extrabold text-brand-800 active:bg-brand-200"
              >
                Không hủy
              </button>
              <button
                onClick={() => send(false)}
                disabled={reason.trim().length < 2}
                className="h-14 rounded-2xl bg-red-600 text-lg font-extrabold text-white disabled:opacity-40 active:bg-red-700"
              >
                {onReenter ? "Chỉ hủy" : "Hủy hóa đơn"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function PaidControl({ doc }: { doc: SaleDoc }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);

  // Đã gửi yêu cầu (markPaid) mà bot chưa đặt paid=true: công tắc bị khóa và hiện "đang ghi...".
  const writing = !doc.paid && (busy || doc.markPaid);

  useEffect(() => {
    if (!writing) return;
    const t = setTimeout(() => setSlow(true), 30000);
    return () => clearTimeout(t);
  }, [writing]);

  async function send() {
    setConfirming(false);
    setBusy(true);
    setError(null);
    try {
      await backend.markPaid(doc.id);
    } catch (err) {
      console.error("Không gửi được yêu cầu xác nhận thanh toán:", err);
      setBusy(false);
      setError("Không gửi được yêu cầu. Kiểm tra mạng rồi thử lại.");
    }
  }

  const on = doc.paid || writing;
  return (
    <>
      <div className="rounded-2xl bg-white p-3.5 ring-1 ring-brand-100">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-base font-bold text-brand-800">Khách đã thanh toán</p>
            <p className={`text-xs ${doc.paid ? "font-semibold text-brand-600" : "text-brand-500"}`}>
              {doc.paid
                ? "Bot đã ghi nhận khoản thu này."
                : writing
                  ? slow
                    ? "Bot phản hồi chậm hơn bình thường, vui lòng chờ thêm."
                    : "Đang ghi..."
                  : "Chạm để xác nhận khách đã trả đủ tiền."}
            </p>
          </div>
          <button
            role="switch"
            aria-checked={on}
            aria-label="Khách đã thanh toán"
            disabled={doc.paid || writing}
            onClick={() => setConfirming(true)}
            className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors ${
              on ? "bg-brand-600" : "bg-brand-200"
            } ${doc.paid || writing ? "opacity-70" : ""}`}
          >
            <span
              className={`absolute top-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-white shadow transition-all ${
                on ? "left-[22px]" : "left-0.5"
              }`}
            >
              {writing && <LoaderCircle size={16} className="animate-spin text-brand-600" />}
            </span>
          </button>
        </div>
        {error && <p className="mt-2 text-sm font-semibold text-red-600">{error}</p>}
      </div>

      {confirming && (
        <div className="pos-fade fixed inset-0 z-[80] flex items-center justify-center bg-black/50 px-6" role="alertdialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-3xl bg-cream-50 p-5 shadow-2xl">
            <h3 className="text-xl font-extrabold text-brand-800">Xác nhận thanh toán</h3>
            <p className="mt-2 text-base text-brand-700">
              Xác nhận khách đã trả <b>{formatVND(doc.total).replace("đ", "")} đồng</b>? Không hoàn tác được.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                onClick={() => setConfirming(false)}
                className="h-14 rounded-2xl bg-brand-100 text-lg font-extrabold text-brand-800 active:bg-brand-200"
              >
                Hủy
              </button>
              <button
                onClick={send}
                className="h-14 rounded-2xl bg-brand-700 text-lg font-extrabold text-cream-50 active:bg-brand-800"
              >
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function SaveImageButton({ doc }: { doc: SaleDoc }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await shareOrDownloadInvoice(doc);
    } catch (err) {
      console.error("Không tạo được ảnh hóa đơn:", err);
      setError("Không tạo được ảnh hóa đơn. Vui lòng thử lại.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <button
        onClick={save}
        disabled={saving}
        className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-white text-lg font-extrabold text-brand-700 ring-2 ring-brand-300 transition active:bg-brand-50 disabled:opacity-60"
      >
        {saving ? <LoaderCircle size={22} className="animate-spin" /> : <Download size={22} />}
        Tải ảnh hóa đơn
      </button>
      {error && <p className="mt-1.5 text-center text-sm font-semibold text-red-600">{error}</p>}
    </div>
  );
}
