// Tính tiền bán cửa hàng theo ngày, tuần, tháng (giờ Việt Nam, UTC+7, không có giờ mùa hè).
import type { SaleCost, SaleDoc } from "./types";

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
  /** Lợi nhuận (tiền bán - giá vốn) của các đơn ĐÃ thu có giá vốn; null nếu chưa đọc được giá vốn. */
  profit: number | null;
  /** Tiền bán của các đơn đã thu có giá vốn (mẫu số tính % lãi). */
  costedRevenue: number;
  /** Lợi nhuận dự kiến của các đơn chưa thu có giá vốn. */
  profitUnpaid: number;
  /** Số hóa đơn chưa có giá vốn. */
  missingCost: number;
  byDay: DayTotals[];
}

/** Giá vốn của một hóa đơn nếu đã có (số), ngược lại null. */
export function costOf(sale: SaleDoc, costs: Map<string, SaleCost> | null | undefined): number | null {
  const c = costs?.get(sale.id)?.cost;
  return typeof c === "number" ? c : null;
}

/** Lợi nhuận một hóa đơn = tiền bán - giá vốn; null nếu chưa có giá vốn. */
export function profitOf(sale: SaleDoc, costs: Map<string, SaleCost> | null | undefined): number | null {
  const c = costOf(sale, costs);
  return c === null ? null : sale.total - c;
}

// Tiền bán đã thu = chỉ tiền đã thu (giống số hôm nay ở /banhang). Mỗi đơn tính vào ngày tạo hóa đơn,
// vì web không biết ngày khách trả tiền.
export function summarize(sales: SaleDoc[], range: Range, costs?: Map<string, SaleCost> | null): Summary {
  const map = new Map<string, DayTotals>(range.days.map((day) => [day, { day, revenue: 0, unpaid: 0, count: 0 }]));
  let revenue = 0;
  let unpaid = 0;
  let unpaidOrders = 0;
  let orders = 0;
  let profit = 0;
  let costedRevenue = 0;
  let profitUnpaid = 0;
  let missingCost = 0;
  for (const s of sales) {
    if (s.cancelled) continue; // Hóa đơn đã hủy không tính vào số liệu nào.
    // Cùng mốc createdAt với câu truy vấn, để số liệu khớp với khoảng thời gian đã chọn.
    const when = s.createdAtMs ?? s.doneAtMs;
    if (when === null) continue;
    const row = map.get(dayKeyOf(when));
    if (!row) continue;
    row.count += 1;
    orders += 1;
    const p = profitOf(s, costs);
    if (costs && p === null) missingCost += 1;
    if (s.paid) {
      row.revenue += s.total;
      revenue += s.total;
      if (p !== null) {
        profit += p;
        costedRevenue += s.total;
      }
    } else {
      row.unpaid += s.total;
      unpaid += s.total;
      unpaidOrders += 1;
      if (p !== null) profitUnpaid += p;
    }
  }
  return {
    revenue,
    unpaid,
    orders,
    unpaidOrders,
    profit: costs ? profit : null,
    costedRevenue,
    profitUnpaid,
    missingCost,
    byDay: range.days.map((d) => map.get(d)!),
  };
}

// ---- Số liệu dùng chung cho /banhang và /admin: cùng đọc pos_sales, cùng một công thức ----

/** Số hóa đơn tối đa đọc cho "hôm nay" và cho danh sách chưa thanh toán. */
export const TODAY_LIMIT = 500;
export const UNPAID_LIMIT = 500;

/** Tổng tiền chưa thu của một danh sách hóa đơn chưa thanh toán (mọi ngày). */
export function owingOf(unpaid: SaleDoc[]): { amount: number; orders: number } {
  let amount = 0;
  let orders = 0;
  for (const s of unpaid) {
    if (s.paid || s.cancelled) continue;
    amount += s.total;
    orders += 1;
  }
  return { amount, orders };
}

export interface ProductTotals {
  key: string;
  name: string;
  unit: string;
  qty: number;
  amount: number;
  /** Giá vốn và tiền bán của các dòng đã có giá vốn (để tính lãi). */
  cost: number;
  costedAmount: number;
  /** Có dòng chưa có giá vốn nên lãi chỉ là một phần. */
  partial: boolean;
}

/** Mặt hàng bán được nhiều tiền nhất trong danh sách hóa đơn (cả đơn đã thu và chưa thu). */
export function topProducts(sales: SaleDoc[], max = 10, costs?: Map<string, SaleCost> | null): ProductTotals[] {
  const map = new Map<string, ProductTotals>();
  for (const s of sales) {
    if (s.cancelled) continue;
    const sc = costs?.get(s.id);
    s.lines.forEach((l, i) => {
      const key = `${l.name}|${l.unit}`;
      const row = map.get(key) ?? { key, name: l.name, unit: l.unit, qty: 0, amount: 0, cost: 0, costedAmount: 0, partial: false };
      row.qty += l.qty;
      row.amount += l.amount;
      const lc = sc && sc.lines.length === s.lines.length && sc.lines[i].name === l.name ? sc.lines[i].cost : null;
      if (typeof lc === "number") {
        row.cost += lc;
        row.costedAmount += l.amount;
      } else if (costs) {
        row.partial = true;
      }
      map.set(key, row);
    });
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount).slice(0, max);
}

export interface Debtor {
  key: string;
  customer: string;
  phone: string | null;
  amount: number;
  orders: number;
  oldestMs: number | null;
}

/** Khách còn nợ: gom các hóa đơn chưa thanh toán theo tên khách (và số điện thoại nếu có). */
export function debtors(unpaid: SaleDoc[]): Debtor[] {
  const map = new Map<string, Debtor>();
  for (const s of unpaid) {
    if (s.paid || s.cancelled) continue;
    const customer = s.customer ?? "Khách lẻ";
    const key = `${customer}|${s.phone ?? ""}`;
    const row = map.get(key) ?? { key, customer, phone: s.phone, amount: 0, orders: 0, oldestMs: null };
    row.amount += s.total;
    row.orders += 1;
    const t = s.createdAtMs;
    if (t !== null && (row.oldestMs === null || t < row.oldestMs)) row.oldestMs = t;
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}
