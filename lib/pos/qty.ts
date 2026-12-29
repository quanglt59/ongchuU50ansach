// Quy ước số lượng:
// - Hàng tính theo kg: khách mua lẻ bằng gam, 200g = 0,2 (gửi lên theo kg).
// - Hàng tính theo "g" (cao ngựa, nhung hươu): giá là giá MỖI GAM, số lượng gửi theo gam.
// - Hàng đóng thùng có subUnit (chai lẻ): mỗi dòng mang đơn vị riêng (thùng hoặc chai).
// Số lượng luôn làm tròn tối đa 3 chữ số thập phân.
import type { PosProduct } from "./types";

export type UnitKind = "weight" | "gram" | "decimal" | "count";

export function unitKind(unit: string): UnitKind {
  const u = unit.trim().toLowerCase();
  if (u === "kg") return "weight";
  if (u === "g") return "gram";
  if (u === "lít" || u === "lit" || u === "l") return "decimal";
  return "count";
}

export function roundQty(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function formatNum(n: number): string {
  return roundQty(n).toLocaleString("vi-VN", { maximumFractionDigits: 3 });
}

/** 0,2 kg -> "200g"; 1,5 kg -> "1,5 kg"; 50 g -> "50g"; 3 chai -> "3 chai". */
export function formatQty(qty: number, unit: string): string {
  const kind = unitKind(unit);
  if (kind === "weight" && qty < 1) return `${Math.round(qty * 1000)}g`;
  if (kind === "gram") return `${formatNum(qty)}g`;
  return `${formatNum(qty)} ${unit}`;
}

/** Thành tiền một dòng, làm tròn đồng. */
export function lineAmount(qty: number, price: number): number {
  return Math.round(roundQty(qty) * price);
}

export interface Preset {
  label: string;
  value: number;
}

const counts = (list: number[], unit: string): Preset[] => list.map((n) => ({ label: `${n} ${unit}`, value: n }));

export function presetsFor(unit: string): Preset[] {
  switch (unitKind(unit)) {
    case "weight":
      return [
        { label: "100g", value: 0.1 },
        { label: "200g", value: 0.2 },
        { label: "300g", value: 0.3 },
        { label: "500g", value: 0.5 },
        { label: "1kg", value: 1 },
        { label: "2kg", value: 2 },
        { label: "5kg", value: 5 },
      ];
    case "gram":
      return [5, 10, 20, 50, 100, 200].map((n) => ({ label: `${n}g`, value: n }));
    case "decimal":
      return counts([1, 2, 5, 10, 20, 40], unit);
    default:
      // chai và mọi đơn vị đếm được khác.
      return counts([1, 2, 3, 5, 6, 10], unit);
  }
}

/** Nút nhanh cho một dòng của hàng (đơn vị chính hoặc chai lẻ). */
export function presetsForLine(product: PosProduct, unit: string): Preset[] {
  if (product.subUnit) {
    if (unit === product.subUnit) return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ label: String(n), value: n }));
    return counts([1, 2, 3, 5], unit);
  }
  return presetsFor(unit);
}

/** Giá mặc định theo đơn vị của dòng. */
export function defaultPrice(product: PosProduct, unit: string): number {
  if (product.subUnit && unit === product.subUnit) return product.subPrice ?? 0;
  return product.price;
}

/** Nhãn tab đơn vị lẻ: "Chai lẻ"; đơn vị có kích cỡ ("gói 50g") thì giữ nguyên, không thêm "lẻ". */
export function subUnitLabel(sub: string): string {
  const c = sub ? sub.charAt(0).toUpperCase() + sub.slice(1) : sub;
  return /\d/.test(sub) ? c : `${c} lẻ`;
}

export function lineKey(productId: string, unit: string, group?: string): string {
  return group ? `${productId}|${unit}|${group}` : `${productId}|${unit}`;
}

/** Bước của nút +/- trong giỏ. */
export function stepOf(unit: string): number {
  const kind = unitKind(unit);
  if (kind === "weight") return 0.1;
  if (kind === "gram") return 5;
  return 1;
}

/** Bỏ dấu tiếng Việt để tìm kiếm "nam huong" ra "Nấm hương". */
export function normalizeText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();
}
