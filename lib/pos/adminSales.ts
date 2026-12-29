// Chỉ dùng trong /admin: đọc hóa đơn cửa hàng theo khoảng thời gian (rules cho admin đọc pos_sales).
import { collection, documentId, getDocs, limit, orderBy, query, Timestamp, where, type DocumentData } from "firebase/firestore";
import { deleteField, doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { toSaleDoc } from "./backend";
import { UNPAID_LIMIT } from "./report";
import type { SaleCost, SaleDoc } from "./types";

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
  const sales = snap.docs.filter((d) => d.data().status === "done" || d.data().status === "cancelled").map((d) => toSaleDoc(d.id, d.data()));
  return { sales, truncated: snap.size >= SALES_LIMIT };
}

/** Mọi hóa đơn chưa thanh toán (mọi ngày) — cùng truy vấn với tab "Chưa thanh toán" của /banhang. */
export async function fetchUnpaidSales(): Promise<{ sales: SaleDoc[]; truncated: boolean }> {
  const snap = await getDocs(
    query(collection(db, "pos_sales"), where("status", "==", "done"), where("paid", "==", false), limit(UNPAID_LIMIT))
  );
  const sales = snap.docs.map((d) => toSaleDoc(d.id, d.data())).sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  return { sales, truncated: snap.size >= UNPAID_LIMIT };
}

function toSaleCost(data: DocumentData): SaleCost {
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const raw: unknown[] = Array.isArray(data.lines) ? data.lines : [];
  return {
    cost: num(data.cost),
    lines: raw.map((l) => {
      const line = (l ?? {}) as Record<string, unknown>;
      return { name: String(line.name ?? ""), cost: num(line.cost) };
    }),
  };
}

/** Giá vốn của các hóa đơn (pos_costs, cùng id với pos_sales). Hóa đơn nào chưa có thì không nằm trong kết quả. */
export async function fetchCosts(ids: string[]): Promise<Map<string, SaleCost>> {
  const map = new Map<string, SaleCost>();
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 30) chunks.push(ids.slice(i, i + 30)); // "in" nhận tối đa 30 giá trị
  await Promise.all(
    chunks.map(async (chunk) => {
      const snap = await getDocs(query(collection(db, "pos_costs"), where(documentId(), "in", chunk)));
      snap.forEach((d) => map.set(d.id, toSaleCost(d.data())));
    })
  );
  return map;
}

/** Admin gửi yêu cầu hủy hóa đơn (bot sẽ hoàn kho, hoàn giá vốn rồi đặt status "cancelled"). */
export async function requestCancelSale(saleId: string, reason: string, retry = false): Promise<void> {
  await updateDoc(doc(db, "pos_sales", saleId), {
    cancelRequest: {
      reason: reason.trim().slice(0, 200),
      by: (auth.currentUser?.email ?? "admin").slice(0, 80),
      at: serverTimestamp(),
    },
    ...(retry ? { cancelError: deleteField() } : {}),
  });
}
