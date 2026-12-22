// Quy ước số lượng: hàng tính theo kg thì khách mua lẻ bằng gam (200g = 0,2 kg).
// Số lượng luôn làm tròn tối đa 3 chữ số thập phân.

export type UnitKind = "weight" | "decimal" | "count";

export function unitKind(unit: string): UnitKind {
  const u = unit.trim().toLowerCase();
  if (u === "kg") return "weight";
  if (u === "lít" || u === "lit" || u === "l") return "decimal";
  return "count";
}

export function roundQty(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function formatNum(n: number): string {
  return roundQty(n).toLocaleString("vi-VN", { maximumFractionDigits: 3 });
}

/** 0,2 kg -> "200g"; 1,5 kg -> "1,5 kg"; 3 chai -> "3 chai". */
export function formatQty(qty: number, unit: string): string {
  if (unitKind(unit) === "weight" && qty < 1) return `${Math.round(qty * 1000)}g`;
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
      ];
    case "decimal":
      return [1, 2, 5, 10, 20].map((n) => ({ label: `${n} ${unit}`, value: n }));
    default:
      // chai và mọi đơn vị đếm được khác.
      return [1, 2, 3, 5, 6, 10].map((n) => ({ label: `${n} ${unit}`, value: n }));
  }
}

/** Bước của nút +/- trong giỏ. */
export function stepOf(unit: string): number {
  return unitKind(unit) === "weight" ? 0.1 : 1;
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
