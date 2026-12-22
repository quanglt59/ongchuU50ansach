"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatVND } from "@/lib/format";
import { fetchCosts, fetchSalesBetween, fetchUnpaidSales } from "@/lib/pos/adminSales";
import { dayKeyOf, owingOf, rangeFor, summarize } from "@/lib/pos/report";
import { startOfTodayMs } from "@/lib/pos/time";
import type { SaleCost, SaleDoc } from "@/lib/pos/types";

// Tình hình bán tại cửa hàng ngay trang Tổng quan: hôm nay, tuần này, tháng này và tiền khách còn nợ.
// Dùng đúng công thức của trang /banhang và /admin/doanh-thu nên các số khớp nhau.
export default function ShopSnapshot() {
  const todayKey = dayKeyOf(startOfTodayMs());
  const ranges = useMemo(
    () => ({ ngay: rangeFor("ngay", todayKey), tuan: rangeFor("tuan", todayKey), thang: rangeFor("thang", todayKey) }),
    [todayKey]
  );
  const [data, setData] = useState<{ sales: SaleDoc[]; unpaid: SaleDoc[]; costs: Map<string, SaleCost> | null } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const from = Math.min(ranges.tuan.startMs, ranges.thang.startMs);
    const to = Math.max(ranges.tuan.endMs, ranges.thang.endMs);
    Promise.all([fetchSalesBetween(from, to), fetchUnpaidSales()])
      .then(async ([a, b]) => {
        // Giá vốn chỉ để hiện thêm số lãi; lỗi thì vẫn hiện tiền bán.
        const costs = await fetchCosts(a.sales.map((s) => s.id)).catch(() => null);
        if (!cancelled) setData({ sales: a.sales, unpaid: b.sales, costs });
      })
      .catch((err) => {
        console.error("Không đọc được số liệu cửa hàng:", err);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [ranges]);

  if (failed) return null; // Chưa có quyền hoặc lỗi mạng: trang Bán tại cửa hàng sẽ báo chi tiết.
  const cards = data && [
    ["Hôm nay", summarize(data.sales, ranges.ngay, data.costs)] as const,
    ["Tuần này", summarize(data.sales, ranges.tuan, data.costs)] as const,
    ["Tháng này", summarize(data.sales, ranges.thang, data.costs)] as const,
  ];
  const owing = data ? owingOf(data.unpaid) : null;

  return (
    <section className="mb-8">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold text-brand-500">Bán tại cửa hàng (tiền bán đã thu, kèm lợi nhuận)</p>
        <Link href="/admin/doanh-thu" className="text-sm font-medium text-brand-700 underline">
          Xem chi tiết
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {(cards ?? [["Hôm nay"], ["Tuần này"], ["Tháng này"]]).map((c) => (
          <div key={c[0]} className="rounded-xl border border-brand-100 bg-cream-50 p-4">
            <p className="text-sm text-brand-500">{c[0]}</p>
            <p className="mt-1 text-xl font-extrabold tabular-nums text-brand-700">{c[1] ? formatVND(c[1].revenue) : "—"}</p>
            {c[1] && (
              <p className="mt-0.5 text-xs text-brand-500">
                {c[1].orders} hóa đơn{c[1].profit !== null ? ` · lãi ${formatVND(c[1].profit)}` : ""}
              </p>
            )}
          </div>
        ))}
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm text-amber-800">Khách còn nợ</p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-amber-700">{owing ? formatVND(owing.amount) : "—"}</p>
          {owing && <p className="mt-0.5 text-xs text-amber-800">{owing.orders} hóa đơn</p>}
        </div>
      </div>
    </section>
  );
}
