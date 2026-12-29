"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Search, X } from "lucide-react";
import { InvoicePaper, PaidBadge } from "@/components/pos/Invoice";
import { formatVND } from "@/lib/format";
import { fetchCosts, fetchSalesBetween, fetchUnpaidSales, requestCancelSale, SALES_LIMIT } from "@/lib/pos/adminSales";
import { shareOrDownloadInvoice } from "@/lib/pos/invoiceImage";
import {
  costOf,
  dayKeyOf,
  debtors as debtorsOf,
  owingOf,
  profitOf,
  rangeFor,
  shiftAnchor,
  summarize,
  topProducts,
  whenOf,
  type Period,
  type Range,
} from "@/lib/pos/report";
import { formatDateTime, formatDayMonth, startOfTodayMs } from "@/lib/pos/time";
import { formatQty } from "@/lib/pos/qty";
import type { SaleCost, SaleDoc } from "@/lib/pos/types";

const PERIODS: { key: Period; label: string }[] = [
  { key: "ngay", label: "Ngày" },
  { key: "tuan", label: "Tuần" },
  { key: "thang", label: "Tháng" },
];

type Filter = "tat-ca" | "chua-thu" | "da-thu" | "da-huy";

interface Result {
  key: string;
  sales: SaleDoc[];
  /** Giá vốn (pos_costs); null nếu chưa đọc được (ví dụ chưa publish rules). */
  costs: Map<string, SaleCost> | null;
  truncated: boolean;
  error: string | null;
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCsv(sales: SaleDoc[], name: string, costs: Map<string, SaleCost> | null) {
  const header = ["Số HĐ", "Thời gian", "Khách", "SĐT", "Tổng tiền", "Giá vốn", "Lợi nhuận", "Trạng thái", "Chi tiết"];
  const rows = sales.map((s) => {
    const when = whenOf(s);
    return [
      s.saleId,
      when ? formatDateTime(when) : "",
      s.customer ?? "",
      // Thêm dấu nháy để Excel không bỏ số 0 đầu của số điện thoại.
      s.phone ? `'${s.phone}` : "",
      s.total,
      costOf(s, costs) ?? "",
      profitOf(s, costs) ?? "",
      s.cancelled ? "Đã hủy" : s.paid ? "Đã thanh toán" : "Chưa thanh toán",
      s.lines.map((l) => `${l.name} ${l.qtyText} x ${l.price}`).join("; "),
    ];
  });
  const csv = [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone: "green" | "amber" | "plain" }) {
  const color = tone === "green" ? "text-brand-700" : tone === "amber" ? "text-amber-700" : "text-brand-800";
  return (
    <div className="rounded-xl border border-brand-100 bg-cream-50 p-4">
      <p className="text-sm text-brand-500">{label}</p>
      <p className={`mt-1 text-2xl font-extrabold tabular-nums ${color}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-brand-500">{sub}</p>}
    </div>
  );
}

function DayChart({ rows, period }: { rows: ReturnType<typeof summarize>["byDay"]; period: Period }) {
  const max = Math.max(1, ...rows.map((r) => r.revenue + r.unpaid));
  const dense = rows.length > 8;
  return (
    <div className="rounded-xl border border-brand-100 bg-cream-50 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-brand-700">
          {period === "tuan" ? "Theo từng ngày trong tuần" : "Theo từng ngày trong tháng"}
        </p>
        <p className="flex items-center gap-3 text-xs text-brand-600">
          <span className="flex items-center gap-1">
            <i className="inline-block h-2.5 w-2.5 rounded-sm bg-brand-600" /> Đã thu
          </span>
          <span className="flex items-center gap-1">
            <i className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-400" /> Chưa thu
          </span>
        </p>
      </div>
      <div className={`flex h-44 items-end ${dense ? "gap-0.5" : "gap-2"}`}>
        {rows.map((r, i) => {
          const total = r.revenue + r.unpaid;
          const h = (total / max) * 100;
          return (
            <div
              key={r.day}
              className="flex h-full min-w-0 flex-1 flex-col justify-end"
              title={`${r.day.slice(8, 10)}/${r.day.slice(5, 7)}: thu ${formatVND(r.revenue)}, chưa thu ${formatVND(r.unpaid)} (${r.count} đơn)`}
            >
              {!dense && total > 0 && (
                <span className="mb-1 truncate text-center text-[11px] font-semibold tabular-nums text-brand-700">
                  {Math.round(total / 1000).toLocaleString("vi-VN")}k
                </span>
              )}
              <div className="flex w-full flex-col justify-end overflow-hidden rounded-t" style={{ height: `${h}%` }}>
                {r.unpaid > 0 && <div className="w-full bg-amber-400" style={{ height: `${(r.unpaid / total) * 100}%` }} />}
                {r.revenue > 0 && <div className="w-full bg-brand-600" style={{ height: `${(r.revenue / total) * 100}%` }} />}
              </div>
              <span className={`mt-1 text-center text-[10px] text-brand-500 ${dense && i % 2 === 1 ? "invisible" : ""}`}>
                {dense ? r.day.slice(8, 10) : `${r.day.slice(8, 10)}/${r.day.slice(5, 7)}`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Giá vốn và lợi nhuận của một hóa đơn (chỉ admin thấy).
function CostBox({ doc, cost, loaded }: { doc: SaleDoc; cost: SaleCost | undefined; loaded: boolean }) {
  const known = cost && typeof cost.cost === "number";
  return (
    <div className="mt-3 rounded-2xl bg-white p-4 text-sm shadow-sm ring-1 ring-brand-100">
      <p className="mb-2 font-bold text-brand-800">Giá vốn và lợi nhuận (chỉ admin thấy)</p>
      {!loaded ? (
        <p className="text-brand-500">Chưa đọc được giá vốn (cần publish rules mới).</p>
      ) : !cost ? (
        <p className="text-brand-500">Hóa đơn này chưa có giá vốn.</p>
      ) : (
        <>
          <ul className="divide-y divide-brand-100">
            {doc.lines.map((l, i) => {
              const lc = cost.lines.length === doc.lines.length ? cost.lines[i].cost : null;
              return (
                <li key={i} className="flex items-center justify-between gap-3 py-1.5">
                  <span className="min-w-0 truncate text-brand-700">{l.name}</span>
                  <span className="shrink-0 text-right tabular-nums text-brand-600">
                    {lc === null ? "chưa có giá vốn" : `vốn ${formatVND(lc)} · lãi ${formatVND(l.amount - lc)}`}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="mt-2 flex items-center justify-between border-t border-brand-100 pt-2 font-bold text-brand-800">
            <span>Tổng giá vốn</span>
            <span className="tabular-nums">{known ? formatVND(cost.cost ?? 0) : "chưa có"}</span>
          </div>
          <div className="flex items-center justify-between font-extrabold text-brand-700">
            <span>Lợi nhuận</span>
            <span className="tabular-nums">{known ? formatVND(doc.total - (cost.cost ?? 0)) : "—"}</span>
          </div>
        </>
      )}
    </div>
  );
}

// Admin hủy hóa đơn (bất kể đã quá 30 phút hay đã thanh toán), kèm lý do.
function AdminCancel({ doc, onRequested }: { doc: SaleDoc; onRequested: () => void }) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (doc.cancelled) {
    return (
      <p className="mt-3 rounded-2xl bg-red-50 p-3 text-center text-sm font-semibold text-red-700">
        Hóa đơn đã hủy{doc.cancelReason ? `: ${doc.cancelReason}` : ""}
        {doc.refunded ? " · đã thanh toán trước đó, cần hoàn tiền cho khách" : ""}
      </p>
    );
  }
  if (doc.cancelRequested && !doc.cancelError) {
    return <p className="mt-3 rounded-2xl bg-red-50 p-3 text-center text-sm font-semibold text-red-700">Đã gửi yêu cầu hủy, bot đang xử lý...</p>;
  }

  // Bot báo lỗi khi hủy: hiện lỗi và cho thử lại với lý do cũ.
  const retry = !!doc.cancelError;

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await requestCancelSale(doc.id, retry ? doc.cancelReason || "Hủy lại hóa đơn" : reason, retry);
      setAsking(false);
      onRequested();
    } catch (err) {
      console.error("Không gửi được yêu cầu hủy:", err);
      setError("Không gửi được yêu cầu hủy (kiểm tra mạng hoặc rules mới đã publish chưa).");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3">
      {retry ? (
        <div className="rounded-2xl bg-red-50 p-3.5">
          <p className="text-sm font-bold text-red-700">Chưa hủy được: {doc.cancelError}</p>
          {error && <p className="mt-1 text-sm font-semibold text-red-700">{error}</p>}
          <button
            onClick={send}
            disabled={busy}
            className="mt-2.5 h-10 w-full rounded-lg bg-red-600 text-sm font-bold text-white disabled:opacity-40"
          >
            {busy ? "Đang gửi..." : "Thử hủy lại"}
          </button>
        </div>
      ) : !asking ? (
        <button
          onClick={() => setAsking(true)}
          className="flex h-11 w-full items-center justify-center rounded-xl border-2 border-red-200 bg-white text-sm font-bold text-red-600"
        >
          Hủy hóa đơn này
        </button>
      ) : (
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-red-100">
          <p className="text-sm text-brand-700">
            Hóa đơn #{doc.saleId} sẽ bị hủy, hàng được cộng lại vào kho và không tính vào tiền bán, lợi nhuận. Không hoàn tác được.
            {doc.paid ? " Khách đã trả tiền, nhớ hoàn tiền cho khách." : ""}
          </p>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={200}
            placeholder="Lý do hủy (bắt buộc)"
            className="mt-3 h-10 w-full rounded-lg border border-brand-200 px-3 text-sm outline-none focus:border-brand-500"
          />
          {error && <p className="mt-2 text-sm font-semibold text-red-600">{error}</p>}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button onClick={() => setAsking(false)} className="h-10 rounded-lg bg-brand-100 text-sm font-bold text-brand-800">
              Không hủy
            </button>
            <button
              onClick={send}
              disabled={busy || reason.trim().length < 2}
              className="h-10 rounded-lg bg-red-600 text-sm font-bold text-white disabled:opacity-40"
            >
              {busy ? "Đang gửi..." : "Hủy hóa đơn"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PosReport() {
  const [period, setPeriod] = useState<Period>("tuan");
  const [anchor, setAnchor] = useState(() => dayKeyOf(startOfTodayMs()));
  const [result, setResult] = useState<Result | null>(null);
  const [filter, setFilter] = useState<Filter>("tat-ca");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<SaleDoc | null>(null);
  const [saving, setSaving] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [unpaidAll, setUnpaidAll] = useState<{ sales: SaleDoc[]; truncated: boolean } | null>(null);

  const range: Range = useMemo(() => rangeFor(period, anchor), [period, anchor]);
  const rangeKey = `${period}:${range.startMs}`;
  const todayKey = dayKeyOf(startOfTodayMs());
  const atToday = range.days.includes(todayKey);

  useEffect(() => {
    let cancelled = false;
    fetchSalesBetween(range.startMs, range.endMs)
      .then(async ({ sales, truncated }) => {
        // Giá vốn chỉ admin đọc được; đọc lỗi thì vẫn hiện tiền bán, chỉ thiếu phần lợi nhuận.
        const costs = await fetchCosts(sales.map((s) => s.id)).catch((err) => {
          console.error("Không đọc được giá vốn (pos_costs):", err);
          return null;
        });
        if (!cancelled) setResult({ key: rangeKey, sales, costs, truncated, error: null });
      })
      .catch((err) => {
        console.error("Không đọc được hóa đơn cửa hàng:", err);
        const denied = (err as { code?: string })?.code === "permission-denied";
        if (!cancelled) {
          setResult({
            key: rangeKey,
            sales: [],
            costs: null,
            truncated: false,
            error: denied
              ? "Chưa có quyền đọc hóa đơn cửa hàng. Cần publish bản rules mới (cho admin đọc pos_sales)."
              : "Không tải được dữ liệu. Kiểm tra mạng rồi thử lại.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [range.startMs, range.endMs, rangeKey, reloadTick]);

  // Tiền chưa thu của MỌI ngày: cùng truy vấn và công thức với ô "Chưa thu" ở đầu trang /banhang.
  useEffect(() => {
    let cancelled = false;
    fetchUnpaidSales()
      .then((r) => {
        if (!cancelled) setUnpaidAll(r);
      })
      .catch((err) => console.error("Không đọc được hóa đơn chưa thanh toán:", err));
    return () => {
      cancelled = true;
    };
  }, []);

  const loading = result?.key !== rangeKey;
  const sales = useMemo(() => (loading ? [] : (result?.sales ?? [])), [loading, result]);
  const costs = loading ? null : (result?.costs ?? null);
  const summary = useMemo(() => summarize(sales, range, costs), [sales, range, costs]);

  const cancelledCount = useMemo(() => sales.filter((s) => s.cancelled).length, [sales]);
  const owingAll = useMemo(() => (unpaidAll ? owingOf(unpaidAll.sales) : null), [unpaidAll]);
  const debtorList = useMemo(() => (unpaidAll ? debtorsOf(unpaidAll.sales) : []), [unpaidAll]);
  const products = useMemo(() => topProducts(sales, 10, costs), [sales, costs]);

  const list = useMemo(() => {
    const term = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (filter === "da-huy") {
        if (!s.cancelled) return false;
      } else if (s.cancelled) {
        return false; // Hóa đơn đã hủy chỉ hiện ở bộ lọc "Đã hủy".
      }
      if (filter === "chua-thu" && s.paid) return false;
      if (filter === "da-thu" && !s.paid) return false;
      if (!term) return true;
      return (
        s.saleId.toLowerCase().includes(term) ||
        (s.customer ?? "").toLowerCase().includes(term) ||
        (s.phone ?? "").includes(term)
      );
    });
  }, [sales, filter, search]);

  function changePeriod(next: Period) {
    setPeriod(next);
    setFilter("tat-ca");
  }

  const fileName = `doanh-thu-${period}-${range.days[0]}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-full border border-brand-200 bg-cream-50 p-1" role="tablist">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              role="tab"
              aria-selected={period === p.key}
              onClick={() => changePeriod(p.key)}
              className={`rounded-full px-5 py-1.5 text-sm font-semibold transition ${
                period === p.key ? "bg-brand-700 text-cream-50" : "text-brand-700 hover:bg-brand-100"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            aria-label="Kỳ trước"
            onClick={() => setAnchor((a) => shiftAnchor(period, a, -1))}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-brand-200 text-brand-700 hover:bg-brand-100"
          >
            <ChevronLeft size={18} />
          </button>
          <span className="min-w-[10.5rem] text-center text-sm font-bold text-brand-800">{range.label}</span>
          <button
            aria-label="Kỳ sau"
            onClick={() => setAnchor((a) => shiftAnchor(period, a, 1))}
            disabled={atToday}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-brand-200 text-brand-700 hover:bg-brand-100 disabled:opacity-40"
          >
            <ChevronRight size={18} />
          </button>
          {!atToday && (
            <button
              onClick={() => setAnchor(todayKey)}
              className="rounded-full border border-brand-200 px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-100"
            >
              Về hiện tại
            </button>
          )}
        </div>
      </div>

      {result?.error && <p className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">{result.error}</p>}
      {result?.truncated && !loading && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          Kỳ này có hơn {SALES_LIMIT.toLocaleString("vi-VN")} hóa đơn, chỉ tính {SALES_LIMIT.toLocaleString("vi-VN")} hóa đơn mới nhất.
          Hãy chọn kỳ ngắn hơn để số liệu đầy đủ.
        </p>
      )}

      {loading ? (
        <p className="py-8 text-center text-brand-500">Đang tải...</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Tiền bán (đã thu)" value={formatVND(summary.revenue)} tone="green" />
            <Stat
              label="Lợi nhuận (đã thu)"
              value={summary.profit === null ? "—" : formatVND(summary.profit)}
              sub={
                summary.profit === null
                  ? "Chưa đọc được giá vốn (cần publish rules mới)"
                  : [
                      summary.costedRevenue > 0
                        ? `${(Math.round((summary.profit / summary.costedRevenue) * 1000) / 10).toLocaleString("vi-VN")}% trên tiền bán`
                        : "",
                      summary.missingCost > 0 ? `${summary.missingCost} HĐ chưa có giá vốn` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ") || undefined
              }
              tone="green"
            />
            <Stat
              label="Chưa thu"
              value={formatVND(summary.unpaid)}
              sub={`${summary.unpaidOrders} hóa đơn${summary.profit !== null && summary.profitUnpaid !== 0 ? ` · lãi dự kiến ${formatVND(summary.profitUnpaid)}` : ""}`}
              tone="amber"
            />
            <Stat
              label="Số hóa đơn"
              value={String(summary.orders)}
              sub={cancelledCount > 0 ? `${cancelledCount} hóa đơn đã hủy (không tính)` : undefined}
              tone="plain"
            />
          </div>
          <p className="-mt-2 text-xs text-brand-500">
            Tiền bán là giá bán khách đã trả. Lợi nhuận = tiền bán - giá vốn (theo giá nhập). Chỉ cộng đơn đã thanh toán; mỗi hóa đơn tính vào ngày tạo hóa đơn.
          </p>

          {owingAll && (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Tổng tiền khách còn nợ (mọi ngày): <b className="tabular-nums">{formatVND(owingAll.amount)}</b> ({owingAll.orders} hóa đơn
              {unpaidAll?.truncated ? ", mới nhất" : ""}). Đây cũng là số «Chưa thu» ở đầu trang bán hàng.
            </p>
          )}

          {period !== "ngay" && <DayChart rows={summary.byDay} period={period} />}

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-brand-100 bg-cream-50 p-4">
              <p className="mb-2 text-sm font-semibold text-brand-700">Mặt hàng bán nhiều tiền nhất trong kỳ</p>
              {products.length === 0 ? (
                <p className="text-sm text-brand-500">Chưa có số liệu.</p>
              ) : (
                <ul className="divide-y divide-brand-100 text-sm">
                  {products.map((p) => (
                    <li key={p.key} className="flex items-center justify-between gap-3 py-1.5">
                      <span className="min-w-0 truncate text-brand-800">
                        {p.name} <span className="text-brand-500">· {formatQty(Math.round(p.qty * 1000) / 1000, p.unit)}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-bold tabular-nums text-brand-800">{formatVND(p.amount)}</span>
                        {costs && p.costedAmount > 0 && (
                          <span className="block text-xs tabular-nums text-brand-600">
                            Lãi {formatVND(p.costedAmount - p.cost)}
                            {p.partial ? " *" : ""}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-xl border border-brand-100 bg-cream-50 p-4">
              <p className="mb-2 text-sm font-semibold text-brand-700">Khách còn nợ (mọi ngày)</p>
              {debtorList.length === 0 ? (
                <p className="text-sm text-brand-500">Không có khách nào còn nợ.</p>
              ) : (
                <ul className="divide-y divide-brand-100 text-sm">
                  {debtorList.slice(0, 10).map((d) => (
                    <li key={d.key} className="flex items-center justify-between gap-3 py-1.5">
                      <span className="min-w-0 truncate text-brand-800">
                        {d.customer}
                        <span className="text-brand-500">
                          {d.phone ? " · " + d.phone : ""} · {d.orders} đơn{d.oldestMs ? ", từ " + formatDayMonth(d.oldestMs) : ""}
                        </span>
                      </span>
                      <span className="shrink-0 font-bold tabular-nums text-amber-700">{formatVND(d.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["tat-ca", "Tất cả"],
                  ["chua-thu", "Chưa thanh toán"],
                  ["da-thu", "Đã thanh toán"],
                  ["da-huy", `Đã hủy${cancelledCount > 0 ? ` (${cancelledCount})` : ""}`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${
                    filter === key
                      ? "border-brand-700 bg-brand-700 text-cream-50"
                      : "border-brand-200 bg-cream-50 text-brand-700 hover:border-brand-400"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-brand-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Số HĐ, tên, SĐT"
                  className="h-9 w-44 rounded-full border border-brand-200 bg-cream-50 pl-9 pr-3 text-sm outline-none focus:border-brand-500"
                />
              </div>
              <button
                onClick={() => downloadCsv(list, fileName, costs)}
                disabled={list.length === 0}
                className="flex h-9 items-center gap-1.5 rounded-full border border-brand-200 px-4 text-sm font-medium text-brand-700 hover:bg-brand-100 disabled:opacity-40"
              >
                <Download size={16} />
                Tải Excel
              </button>
            </div>
          </div>

          {list.length === 0 ? (
            <p className="py-8 text-center text-brand-500">Không có hóa đơn nào trong kỳ này.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-brand-100">
              <table className="w-full min-w-[40rem] text-left text-sm">
                <thead className="bg-brand-50 text-brand-600">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Số HĐ</th>
                    <th className="px-4 py-2.5 font-semibold">Thời gian</th>
                    <th className="px-4 py-2.5 font-semibold">Khách</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Tổng tiền</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Lợi nhuận</th>
                    <th className="px-4 py-2.5 font-semibold">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((s) => {
                    const when = whenOf(s);
                    return (
                      <tr
                        key={s.id}
                        onClick={() => setOpen(s)}
                        className="cursor-pointer border-t border-brand-100 bg-white hover:bg-brand-50"
                      >
                        <td className="px-4 py-2.5 font-bold text-brand-800">#{s.saleId}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-brand-600">{when ? formatDateTime(when) : "—"}</td>
                        <td className="px-4 py-2.5 text-brand-700">
                          {s.customer ?? "—"}
                          {s.phone && <span className="block text-xs text-brand-500">{s.phone}</span>}
                        </td>
                        <td className={`px-4 py-2.5 text-right font-bold tabular-nums ${s.cancelled ? "text-brand-400 line-through" : "text-brand-800"}`}>
                          {formatVND(s.total)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-brand-700">
                          {profitOf(s, costs) === null ? "—" : formatVND(profitOf(s, costs) ?? 0)}
                        </td>
                        <td className="px-4 py-2.5">
                          <PaidBadge paid={s.paid} cancelled={s.cancelled} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setOpen(null)}
        >
          <div className="my-auto w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex justify-end">
              <button
                aria-label="Đóng"
                onClick={() => setOpen(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-brand-700 shadow"
              >
                <X size={18} />
              </button>
            </div>
            <InvoicePaper doc={open} />
            <CostBox doc={open} cost={result?.costs?.get(open.id)} loaded={costs !== null} />
            <AdminCancel
              doc={open}
              onRequested={() => {
                setOpen({ ...open, cancelRequested: true });
                // Bot hủy trong vài giây: đọc lại danh sách sau đó.
                setTimeout(() => setReloadTick((n) => n + 1), 3000);
                setTimeout(() => setReloadTick((n) => n + 1), 8000);
              }}
            />
            <button
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await shareOrDownloadInvoice(open);
                } finally {
                  setSaving(false);
                }
              }}
              className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white text-sm font-bold text-brand-800 shadow disabled:opacity-60"
            >
              <Download size={16} />
              {saving ? "Đang tạo ảnh..." : "Tải ảnh hóa đơn"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
