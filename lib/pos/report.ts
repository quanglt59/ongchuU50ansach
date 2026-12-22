// Tính doanh thu cửa hàng theo ngày, tuần, tháng (giờ Việt Nam, UTC+7, không có giờ mùa hè).
import type { SaleDoc } from "./types";

export type Period = "ngay" | "tuan" | "thang";

const DAY = 86_400_000;
const OFFSET = 7 * 3_600_000;

/** "2026-12-22" theo giờ Việt Nam. */
export function dayKeyOf(ms: number): string {
  return new Date(ms + OFFSET).toISOString().slice(0, 10);
}

/** 0 giờ của ngày (giờ Việt Nam), tính bằng mili giây. */
export function startOfDayMs(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d) - OFFSET;
}

export function addDays(key: string, n: number): string {
  return dayKeyOf(startOfDayMs(key) + n * DAY);
}

function shortDay(key: string): string {
  return `${key.slice(8, 10)}/${key.slice(5, 7)}`;
}

function longDay(key: string): string {
  return `${shortDay(key)}/${key.slice(0, 4)}`;
}

export interface Range {
  startMs: number;
  endMs: number;
  label: string;
  /** Các ngày trong kỳ, theo thứ tự. */
  days: string[];
}

export function rangeFor(period: Period, anchor: string): Range {
  let first: string;
  let count: number;
  if (period === "ngay") {
    first = anchor;
    count = 1;
  } else if (period === "tuan") {
    const weekday = new Date(startOfDayMs(anchor) + OFFSET).getUTCDay(); // 0 = Chủ nhật
    first = addDays(anchor, -((weekday + 6) % 7)); // Thứ Hai đầu tuần
    count = 7;
  } else {
    first = `${anchor.slice(0, 8)}01`;
    const y = Number(anchor.slice(0, 4));
    const m = Number(anchor.slice(5, 7));
    count = Math.round((Date.UTC(y, m, 1) - Date.UTC(y, m - 1, 1)) / DAY);
  }
  const startMs = startOfDayMs(first);
  const days = Array.from({ length: count }, (_, i) => addDays(first, i));
  const last = days[count - 1];
  const label =
    period === "ngay"
      ? longDay(first)
      : period === "tuan"
        ? `Tuần ${shortDay(first)} - ${longDay(last)}`
        : `Tháng ${first.slice(5, 7)}/${first.slice(0, 4)}`;
  return { startMs, endMs: startMs + count * DAY, label, days };
}

/** Lùi (-1) hoặc tiến (+1) một kỳ. */
export function shiftAnchor(period: Period, anchor: string, dir: -1 | 1): string {
  if (period === "ngay") return addDays(anchor, dir);
  if (period === "tuan") return addDays(anchor, 7 * dir);
  const y = Number(anchor.slice(0, 4));
  const m = Number(anchor.slice(5, 7)) - 1 + dir;
  return dayKeyOf(Date.UTC(y, m, 1) - OFFSET);
}

export const whenOf = (s: SaleDoc): number | null => s.doneAtMs ?? s.createdAtMs;

export interface DayTotals {
  day: string;
  /** Tiền đã thu. */
  revenue: number;
  /** Tiền chưa thu. */
  unpaid: number;
  count: number;
}

export interface Summary {
  revenue: number;
  unpaid: number;
  orders: number;
  unpaidOrders: number;
  byDay: DayTotals[];
}

// Doanh thu = chỉ tiền đã thu (giống số hôm nay ở /banhang). Mỗi đơn tính vào ngày tạo hóa đơn,
// vì web không biết ngày khách trả tiền.
export function summarize(sales: SaleDoc[], range: Range): Summary {
  const map = new Map<string, DayTotals>(range.days.map((day) => [day, { day, revenue: 0, unpaid: 0, count: 0 }]));
  let revenue = 0;
  let unpaid = 0;
  let unpaidOrders = 0;
  let orders = 0;
  for (const s of sales) {
    // Cùng mốc createdAt với câu truy vấn, để số liệu khớp với khoảng thời gian đã chọn.
    const when = s.createdAtMs ?? s.doneAtMs;
    if (when === null) continue;
    const row = map.get(dayKeyOf(when));
    if (!row) continue;
    row.count += 1;
    orders += 1;
    if (s.paid) {
      row.revenue += s.total;
      revenue += s.total;
    } else {
      row.unpaid += s.total;
      unpaid += s.total;
      unpaidOrders += 1;
    }
  }
  return { revenue, unpaid, orders, unpaidOrders, byDay: range.days.map((d) => map.get(d)!) };
}
