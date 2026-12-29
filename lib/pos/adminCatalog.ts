// Chỉ dùng trong /admin: xem giá bán, giá nhập và gửi yêu cầu sửa giá, thêm sản phẩm cho bot.
// Bot là nơi giữ sổ hàng và giá vốn, nên web KHÔNG ghi thẳng vào pos_products: web tạo một yêu cầu
// (pos_product_requests), bot áp dụng rồi cập nhật pos_products và pos_import_prices.
import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { toProduct } from "./backend";
import { toMillis } from "./time";
import type { PosProduct } from "./types";

type Unsub = () => void;

/** Mọi mặt hàng (kể cả hết hàng), để admin xem và sửa giá. */
export function subscribeAllProducts(onData: (p: PosProduct[]) => void, onError: (e: unknown) => void): Unsub {
  return onSnapshot(
    collection(db, "pos_products"),
    (snap) => onData(snap.docs.map((d) => toProduct(d.id, d.data())).sort((a, b) => a.name.localeCompare(b.name, "vi"))),
    onError
  );
}

/** Giá nhập mặc định hiện tại của từng mặt hàng (đồng mỗi đơn vị chính); null nếu bot chưa có. */
export function subscribeImportPrices(onData: (m: Map<string, number | null>) => void, onError: (e: unknown) => void): Unsub {
  return onSnapshot(
    collection(db, "pos_import_prices"),
    (snap) => {
      const m = new Map<string, number | null>();
      snap.forEach((d) => {
        const c = d.data().cost;
        m.set(d.id, typeof c === "number" && Number.isFinite(c) ? c : null);
      });
      onData(m);
    },
    onError
  );
}

export interface PriceChanges {
  price?: number;
  cost?: number;
  subPrice?: number;
  /** Đổi tên (hóa đơn đã bán giữ tên cũ). */
  name?: string;
  category?: "tuoi" | "kho";
  /** Nhập thêm hàng: cộng vào tồn, thành một lô mới với giá nhập mặc định hiện tại (hoặc cost nếu gửi kèm). */
  stockAdd?: number;
  /** Kiểm kê: đặt lại số tồn đúng bằng số này. Không gửi cùng stockAdd. */
  stockSet?: number;
}

export interface NewProduct {
  name: string;
  category: "tuoi" | "kho";
  unit: string;
  price: number;
  cost: number;
  subUnit?: string;
  per?: number;
  subPrice?: number;
  /** Số lượng nhập ban đầu (theo đơn vị chính), bot ghi thành một lô với giá nhập ở trên. */
  stock?: number;
}

const by = () => (auth.currentUser?.email ?? "admin").slice(0, 80);

export async function submitPriceUpdate(requestId: string, productId: string, changes: PriceChanges): Promise<void> {
  await setDoc(doc(db, "pos_product_requests", requestId), {
    type: "update",
    status: "pending",
    productId,
    ...changes,
    by: by(),
    at: serverTimestamp(),
  });
}

export async function submitNewProduct(requestId: string, p: NewProduct): Promise<void> {
  const data: Record<string, unknown> = {
    type: "create",
    status: "pending",
    name: p.name.trim(),
    category: p.category,
    unit: p.unit.trim(),
    price: p.price,
    cost: p.cost,
    by: by(),
    at: serverTimestamp(),
  };
  if (p.subUnit && p.per && p.subPrice !== undefined) {
    data.subUnit = p.subUnit.trim();
    data.per = p.per;
    data.subPrice = p.subPrice;
  }
  if (p.stock !== undefined && p.stock > 0) data.stock = p.stock;
  await setDoc(doc(db, "pos_product_requests", requestId), data);
}

export interface RequestState {
  status: "pending" | "done" | "error";
  error: string | null;
  productId: string | null;
}

/** Theo dõi một yêu cầu cho tới khi bot xử lý xong (status "done") hoặc báo lỗi ("error" kèm error). */
export function subscribeRequest(id: string, onData: (s: RequestState) => void, onError: (e: unknown) => void): Unsub {
  return onSnapshot(
    doc(db, "pos_product_requests", id),
    (snap) => {
      const d = snap.data();
      if (!d) return onData({ status: "pending", error: null, productId: null });
      onData({
        status: d.status === "done" ? "done" : d.status === "error" ? "error" : "pending",
        error: typeof d.error === "string" && d.error ? d.error : null,
        productId: typeof d.productId === "string" ? d.productId : null,
      });
    },
    onError
  );
}

export interface RequestRow {
  id: string;
  type: "update" | "create";
  status: "pending" | "done" | "error";
  error: string | null;
  name: string | null;
  productId: string | null;
  price: number | null;
  cost: number | null;
  subPrice: number | null;
  category: string | null;
  stockAdd: number | null;
  stockSet: number | null;
  by: string;
  atMs: number | null;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Các thay đổi gần đây, để biết ai đã sửa gì. */
export function subscribeRecentRequests(onData: (r: RequestRow[]) => void, onError: (e: unknown) => void): Unsub {
  return onSnapshot(
    query(collection(db, "pos_product_requests"), orderBy("at", "desc"), limit(20)),
    (snap) =>
      onData(
        snap.docs.map((d) => {
          const x = d.data({ serverTimestamps: "estimate" });
          return {
            id: d.id,
            type: x.type === "create" ? "create" : "update",
            status: x.status === "done" ? "done" : x.status === "error" ? "error" : "pending",
            error: typeof x.error === "string" && x.error ? x.error : null,
            name: typeof x.name === "string" ? x.name : null,
            productId: typeof x.productId === "string" ? x.productId : null,
            price: num(x.price),
            cost: num(x.cost),
            subPrice: num(x.subPrice),
            category: typeof x.category === "string" ? x.category : null,
            stockAdd: num(x.stockAdd),
            stockSet: num(x.stockSet),
            by: String(x.by ?? ""),
            atMs: toMillis(x.at),
          } satisfies RequestRow;
        })
      ),
    onError
  );
}
