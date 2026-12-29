import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type DocumentData,
} from "firebase/firestore";
import { auth, db } from "../firebase";
import { demoBackend } from "./demo";
import { formatQty } from "./qty";
import { startOfTodayMs, toMillis } from "./time";
import { TODAY_LIMIT, UNPAID_LIMIT } from "./report";
import type { BasketItem, BasketTemplate, PosProduct, PosToday, ReceiptLine, SaleDoc, SalePayload, SaleSnapshot } from "./types";

type Unsubscribe = () => void;

export interface PosBackend {
  subscribeProducts(onData: (products: PosProduct[]) => void, onError: (e: unknown) => void): Unsubscribe;
  subscribeToday(onData: (today: PosToday | null) => void, onError: (e: unknown) => void): Unsubscribe;
  /** Tạo doc pos_sales/{clientId}. Gọi lại với cùng clientId là an toàn (Firestore rules chặn ghi đè). */
  sendSale(clientId: string, payload: SalePayload): Promise<void>;
  /** Doc đã tồn tại trên máy chủ chưa (dùng khi ghi bị từ chối để biết đơn đã gửi trước đó). */
  saleExists(clientId: string): Promise<boolean>;
  subscribeSale(clientId: string, onData: (s: SaleSnapshot) => void, onError: (e: unknown) => void): Unsubscribe;
  /** Hóa đơn đã ghi xong của hôm nay, mới nhất trước, tối đa 50. */
  subscribeTodaySales(onData: (sales: SaleDoc[]) => void, onError: (e: unknown) => void): Unsubscribe;
  /** TẤT CẢ hóa đơn đã ghi xong nhưng chưa thanh toán (kể cả của các ngày trước), mới nhất trước, tối đa 100. */
  subscribeUnpaidSales(onData: (sales: SaleDoc[]) => void, onError: (e: unknown) => void): Unsubscribe;
  /** Báo "khách đã thanh toán": ghi markPaid=true lên doc, bot sẽ đặt paid=true. */
  markPaid(saleId: string): Promise<void>;
  /** Gửi yêu cầu hủy hóa đơn (kèm lý do): bot hoàn kho, hoàn giá vốn rồi đặt status "cancelled". */
  requestCancel(saleId: string, reason: string, retry?: boolean): Promise<void>;
  /** Mẫu giỏ quà (pos_baskets), sắp theo tên. */
  subscribeBaskets(onData: (b: BasketTemplate[]) => void, onError: (e: unknown) => void): Unsubscribe;
  saveBasket(b: { id: string; name: string; items: BasketItem[] }): Promise<void>;
  deleteBasket(id: string): Promise<void>;
}

const VN_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Ngày hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD. */
export function todayKey(): string {
  return VN_DATE.format(new Date());
}

/** Đọc ngày từ pos_state/today dù bot ghi dạng chuỗi, số hay Timestamp. */
function toDateKey(v: unknown): string | null {
  if (v && typeof v === "object" && "toDate" in v && typeof v.toDate === "function") {
    return VN_DATE.format(v.toDate() as Date);
  }
  if (typeof v === "number") return VN_DATE.format(new Date(v));
  if (typeof v === "string") {
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    const vn = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(v);
    if (vn) return `${vn[3]}-${vn[2].padStart(2, "0")}-${vn[1].padStart(2, "0")}`;
  }
  return null;
}

export function toProduct(docId: string, data: DocumentData): PosProduct {
  const subUnit = typeof data.subUnit === "string" && data.subUnit.trim() ? data.subUnit.trim() : null;
  const subPrice = Number(data.subPrice);
  const per = Number(data.per);
  return {
    id: String(data.id ?? docId),
    name: String(data.name ?? ""),
    unit: String(data.unit ?? ""),
    price: Number(data.price ?? 0),
    stock: Number(data.stock ?? 0),
    category: data.category === "tuoi" ? "tuoi" : "kho",
    subUnit,
    per: Number.isFinite(per) && per > 0 ? per : 1,
    subPrice: subUnit && Number.isFinite(subPrice) ? subPrice : null,
  };
}

function toBasket(id: string, data: DocumentData): BasketTemplate {
  const raw: unknown[] = Array.isArray(data.items) ? data.items : [];
  const items: BasketItem[] = raw
    .map((i) => {
      const it = (i ?? {}) as Record<string, unknown>;
      return { productId: String(it.productId ?? ""), name: String(it.name ?? ""), unit: String(it.unit ?? ""), qty: Number(it.qty ?? 0) };
    })
    .filter((i) => i.productId && i.qty > 0);
  return { id, name: String(data.name ?? ""), items };
}

export function toSaleDoc(id: string, data: DocumentData): SaleDoc {
  const rawLines: unknown[] = Array.isArray(data.lines) ? data.lines : [];
  const lines: ReceiptLine[] = rawLines.map((l) => {
    const line = (l ?? {}) as Record<string, unknown>;
    const qty = Number(line.qty ?? 0);
    const unit = String(line.unit ?? "");
    return {
      name: String(line.name ?? ""),
      productId: line.productId != null && line.productId !== "" ? String(line.productId) : undefined,
      basket:
        line.basket && typeof line.basket === "object" && typeof (line.basket as { name?: unknown }).name === "string"
          ? {
              name: String((line.basket as { name: string }).name),
              key: String((line.basket as { key?: unknown }).key ?? (line.basket as { name: string }).name),
            }
          : undefined,
      qty,
      unit,
      qtyText: typeof line.qtyText === "string" && line.qtyText ? line.qtyText : formatQty(qty, unit),
      price: Number(line.price ?? 0),
      amount: Number(line.amount ?? 0),
    };
  });
  return {
    id,
    saleId: String(data.saleId ?? id),
    total: Number(data.total ?? 0),
    paid: data.paid === true,
    markPaid: data.markPaid === true,
    customer: typeof data.customer === "string" && data.customer.trim() ? data.customer.trim() : null,
    phone: typeof data.phone === "string" && data.phone.trim() ? data.phone.trim() : null,
    doneAtMs: toMillis(data.doneAt),
    createdAtMs: toMillis(data.createdAt),
    lines,
    cancelled: data.status === "cancelled",
    cancelRequested: data.cancelRequest != null,
    cancelReason:
      typeof data.cancelReason === "string" && data.cancelReason
        ? data.cancelReason
        : typeof data.cancelRequest?.reason === "string"
          ? data.cancelRequest.reason
          : null,
    refunded: data.refunded === true,
    cancelError: typeof data.cancelError === "string" && data.cancelError ? data.cancelError : null,
  };
}

const firebaseBackend: PosBackend = {
  subscribeProducts(onData, onError) {
    return onSnapshot(
      collection(db, "pos_products"),
      (snap) => onData(snap.docs.map((d) => toProduct(d.id, d.data()))),
      onError
    );
  },

  subscribeToday(onData, onError) {
    return onSnapshot(
      doc(db, "pos_state", "today"),
      (snap) => {
        if (!snap.exists()) return onData(null);
        const data = snap.data();
        onData({
          dateKey: toDateKey(data.date),
          orders: Number(data.orders ?? 0),
          revenue: Number(data.revenue ?? 0),
          unpaidOrders: Number(data.unpaidOrders ?? 0),
          owing: Number(data.owing ?? 0),
        });
      },
      onError
    );
  },

  async sendSale(clientId, payload) {
    await setDoc(doc(db, "pos_sales", clientId), {
      status: "pending",
      createdAt: serverTimestamp(),
      createdBy: payload.createdBy,
      customer: payload.customer,
      phone: payload.phone ?? null,
      paid: payload.paid,
      debt: payload.debt,
      items: payload.items,
    });
  },

  async saleExists(clientId) {
    return (await getDocFromServer(doc(db, "pos_sales", clientId))).exists();
  },

  subscribeSale(clientId, onData, onError) {
    return onSnapshot(
      doc(db, "pos_sales", clientId),
      { includeMetadataChanges: true },
      (snap) => {
        const acked = !snap.metadata.hasPendingWrites;
        if (!snap.exists()) return onData({ exists: false, acked, status: "pending" });
        const data = snap.data();
        if (data.status === "done" || data.status === "cancelled") {
          // Hóa đơn bị hủy vẫn là hóa đơn đã ghi xong, chỉ có thêm cờ cancelled để hiển thị.
          return onData({ exists: true, acked, status: "done", receipt: toSaleDoc(clientId, data) });
        }
        if (data.status === "error") {
          return onData({
            exists: true,
            acked,
            status: "error",
            error: String(data.error ?? "Bot không ghi được đơn này."),
          });
        }
        onData({ exists: true, acked, status: "pending" });
      },
      onError
    );
  },

  subscribeTodaySales(onData, onError) {
    // Lọc theo createdAt (web luôn ghi bằng serverTimestamp) để chỉ cần index một trường,
    // rồi lấy các đơn đã "done" ở phía web.
    const q = query(
      collection(db, "pos_sales"),
      where("createdAt", ">=", Timestamp.fromMillis(startOfTodayMs())),
      orderBy("createdAt", "desc"),
      limit(TODAY_LIMIT)
    );
    return onSnapshot(
      q,
      (snap) => {
        onData(
          snap.docs
            .filter((d) => ["done", "cancelled"].includes(d.data({ serverTimestamps: "estimate" }).status))
            .map((d) => toSaleDoc(d.id, d.data({ serverTimestamps: "estimate" })))
        );
      },
      onError
    );
  },

  subscribeUnpaidSales(onData, onError) {
    // Hai điều kiện bằng nhau nên không cần index ghép; sắp xếp mới nhất trước ở phía web.
    const q = query(collection(db, "pos_sales"), where("status", "==", "done"), where("paid", "==", false), limit(UNPAID_LIMIT));
    return onSnapshot(
      q,
      (snap) => {
        onData(
          snap.docs
            .map((d) => toSaleDoc(d.id, d.data({ serverTimestamps: "estimate" })))
            .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0))
        );
      },
      onError
    );
  },

  async markPaid(saleId) {
    await updateDoc(doc(db, "pos_sales", saleId), { markPaid: true });
  },

  subscribeBaskets(onData, onError) {
    return onSnapshot(
      collection(db, "pos_baskets"),
      (snap) => {
        onData(
          snap.docs
            .map((d) => toBasket(d.id, d.data()))
            .filter((b) => b.name && b.items.length > 0)
            .sort((a, b) => a.name.localeCompare(b.name, "vi"))
        );
      },
      onError
    );
  },

  async saveBasket(b) {
    await setDoc(doc(db, "pos_baskets", b.id), {
      name: b.name,
      items: b.items.map((i) => ({ productId: i.productId, name: i.name, unit: i.unit, qty: i.qty })),
      updatedAt: serverTimestamp(),
    });
  },

  async deleteBasket(id) {
    await deleteDoc(doc(db, "pos_baskets", id));
  },

  async requestCancel(saleId, reason, retry = false) {
    await updateDoc(doc(db, "pos_sales", saleId), {
      cancelRequest: {
        reason: reason.trim().slice(0, 200),
        // Bot chỉ nhận yêu cầu có "by" là chuỗi.
        by: (auth.currentUser?.email ?? "nhân viên").slice(0, 80),
        at: serverTimestamp(),
      },
      // Thử lại sau khi bot báo lỗi: xóa cancelError rồi gửi lại cancelRequest (bot không tự thử lại).
      ...(retry ? { cancelError: deleteField() } : {}),
    });
  },
};

// Chế độ demo chỉ có ở bản dev (`next dev` + NEXT_PUBLIC_POS_DEMO=1), dùng để xem giao diện không cần Firebase.
// Ở bản build production điều kiện này luôn false.
export const isPosDemo = process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_POS_DEMO === "1";

export const backend: PosBackend = isPosDemo ? demoBackend : firebaseBackend;
