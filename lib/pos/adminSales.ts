// Chỉ dùng trong /admin: đọc hóa đơn cửa hàng theo khoảng thời gian (rules cho admin đọc pos_sales).
import { collection, getDocs, limit, orderBy, query, Timestamp, where } from "firebase/firestore";
import { db } from "../firebase";
import { toSaleDoc } from "./backend";
import type { SaleDoc } from "./types";

export const SALES_LIMIT = 3000;

export async function fetchSalesBetween(startMs: number, endMs: number): Promise<{ sales: SaleDoc[]; truncated: boolean }> {
  // Lọc theo createdAt (chỉ cần index một trường), rồi giữ các đơn bot đã ghi xong.
  const snap = await getDocs(
    query(
      collection(db, "pos_sales"),
      where("createdAt", ">=", Timestamp.fromMillis(startMs)),
      where("createdAt", "<", Timestamp.fromMillis(endMs)),
      orderBy("createdAt", "desc"),
      limit(SALES_LIMIT)
    )
  );
  const sales = snap.docs.filter((d) => d.data().status === "done").map((d) => toSaleDoc(d.id, d.data()));
  return { sales, truncated: snap.size >= SALES_LIMIT };
}
