import samples from "./tet-samples.json";
import { isFirebaseConfigured } from "./firebase";
import { getVisibleProducts } from "./products";
import type { Product } from "./types";

// Mùng 1 Tết Đinh Mùi: 00:00 ngày 06/02/2027 giờ Việt Nam. Cập nhật mỗi năm.
const TET_DATE = new Date("2027-02-06T00:00:00+07:00").getTime();
export const TET_NAME = "Tết Đinh Mùi 2027";

export function daysUntilTet(now = Date.now()): number {
  return Math.max(0, Math.ceil((TET_DATE - now) / 86_400_000));
}

// Giỏ quà mẫu: chỉ để trưng bày khi chưa có giỏ quà thật nào, không cho đặt mua.
export const SAMPLE_TET_BASKETS: Product[] = samples.map((s) => ({
  id: `mau-${s.key}`,
  name: s.name,
  description: s.description,
  contents: s.contents,
  price: s.price,
  unit: s.unit,
  category: "gio-qua-tet",
  imageUrls: [`/tet/${s.key}.svg`, "/tet/anh-2.svg", "/tet/anh-3.svg", "/tet/anh-4.svg"],
  stock: 0,
  isVisible: true,
  createdAt: 0,
  updatedAt: 0,
}));

export async function loadTetBaskets(): Promise<{ baskets: Product[]; isSample: boolean }> {
  if (isFirebaseConfigured) {
    try {
      const baskets = (await getVisibleProducts()).filter((p) => p.category === "gio-qua-tet");
      if (baskets.length > 0) return { baskets, isSample: false };
    } catch (err) {
      // Lỗi tải dữ liệu: không hiện hàng mẫu thay cho hàng thật.
      console.error("Không thể tải giỏ quà Tết:", err);
      return { baskets: [], isSample: false };
    }
  }
  return { baskets: SAMPLE_TET_BASKETS, isSample: true };
}
