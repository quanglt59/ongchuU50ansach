import {
  collection,
  doc,
  getDocFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { db } from "../firebase";
import { demoBackend } from "./demo";
import type { PosProduct, PosToday, Receipt, SalePayload, SaleSnapshot } from "./types";

type Unsubscribe = () => void;

export interface PosBackend {
  subscribeProducts(onData: (products: PosProduct[]) => void, onError: (e: unknown) => void): Unsubscribe;
  subscribeToday(onData: (today: PosToday | null) => void, onError: (e: unknown) => void): Unsubscribe;
  /** Tạo doc pos_sales/{clientId}. Gọi lại với cùng clientId là an toàn (Firestore rules chặn ghi đè). */
  sendSale(clientId: string, payload: SalePayload): Promise<void>;
  /** Doc đã tồn tại trên máy chủ chưa (dùng khi ghi bị từ chối để biết đơn đã gửi trước đó). */
  saleExists(clientId: string): Promise<boolean>;
  subscribeSale(clientId: string, onData: (s: SaleSnapshot) => void, onError: (e: unknown) => void): Unsubscribe;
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

function toProduct(docId: string, data: Record<string, unknown>): PosProduct {
  return {
    id: String(data.id ?? docId),
    name: String(data.name ?? ""),
    unit: String(data.unit ?? ""),
    price: Number(data.price ?? 0),
    stock: Number(data.stock ?? 0),
  };
}

function toReceipt(saleId: string, data: Record<string, unknown>): Receipt {
  const lines = Array.isArray(data.lines) ? data.lines : [];
  return {
    saleId: String(data.saleId ?? saleId),
    total: Number(data.total ?? 0),
    lines: lines.map((l) => {
      const line = (l ?? {}) as Record<string, unknown>;
      return {
        name: String(line.name ?? ""),
        qty: Number(line.qty ?? 0),
        unit: String(line.unit ?? ""),
        price: Number(line.price ?? 0),
        amount: Number(line.amount ?? 0),
      };
    }),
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
        if (data.status === "done") {
          return onData({ exists: true, acked, status: "done", receipt: toReceipt(clientId, data) });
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
};

// Chế độ demo chỉ có ở bản dev (`next dev` + NEXT_PUBLIC_POS_DEMO=1), dùng để xem giao diện không cần Firebase.
// Ở bản build production điều kiện này luôn false.
export const isPosDemo = process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_POS_DEMO === "1";

export const backend: PosBackend = isPosDemo ? demoBackend : firebaseBackend;
