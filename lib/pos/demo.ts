// Dữ liệu giả để xem thử giao diện /banhang khi chạy `next dev` với NEXT_PUBLIC_POS_DEMO=1.
// Không bao giờ được dùng ở bản production (xem isPosDemo trong backend.ts).
import type { PosBackend } from "./backend";
import { formatNum, lineAmount } from "./qty";
import type { PosProduct, PosToday, ReceiptLine, SalePayload, SaleSnapshot } from "./types";

const products: PosProduct[] = [
  { id: "nam-huong", name: "Nấm hương khô", unit: "kg", price: 450000, stock: 8.5 },
  { id: "moc-nhi", name: "Mộc nhĩ rừng", unit: "kg", price: 260000, stock: 12 },
  { id: "mang-kho", name: "Măng khô Tây Bắc", unit: "kg", price: 360000, stock: 20 },
  { id: "trau-gac-bep", name: "Thịt trâu gác bếp", unit: "kg", price: 850000, stock: 6.4 },
  { id: "lap-xuong", name: "Lạp xưởng gác bếp", unit: "kg", price: 640000, stock: 9 },
  { id: "ruou-ngo", name: "Rượu ngô Bắc Hà", unit: "chai", price: 150000, stock: 40 },
  { id: "ruou-tao-meo", name: "Rượu táo mèo", unit: "chai", price: 180000, stock: 25 },
  { id: "mat-ong", name: "Mật ong rừng nguyên chất", unit: "lít", price: 500000, stock: 18.5 },
  { id: "tra-shan", name: "Trà Shan tuyết", unit: "kg", price: 900000, stock: 3 },
  { id: "mac-khen", name: "Hạt mắc khén", unit: "kg", price: 900000, stock: 2.5 },
  { id: "gao-nep", name: "Gạo nếp nương", unit: "kg", price: 55000, stock: 100 },
  { id: "cham-cheo", name: "Chẩm chéo", unit: "chai", price: 45000, stock: 60 },
  { id: "ruou-can", name: "Rượu cần", unit: "thùng", price: 1200000, stock: 4 },
  { id: "tinh-bot-nghe", name: "Tinh bột nghệ", unit: "kg", price: 650000, stock: 5 },
  { id: "ca-suoi-kho", name: "Cá suối khô", unit: "kg", price: 750000, stock: 0 },
];

let today: PosToday = { dateKey: null, orders: 12, revenue: 3450000 };
const todayListeners = new Set<(t: PosToday | null) => void>();
const productListeners = new Set<(p: PosProduct[]) => void>();
const sales = new Map<string, SaleSnapshot>();
const saleListeners = new Map<string, Set<(s: SaleSnapshot) => void>>();

function emitSale(id: string, snap: SaleSnapshot) {
  sales.set(id, snap);
  saleListeners.get(id)?.forEach((cb) => cb(snap));
}

function processSale(id: string, payload: SalePayload) {
  const lines: ReceiptLine[] = [];
  for (const item of payload.items) {
    const p = products.find((x) => x.id === item.productId);
    if (!p || item.qty > p.stock) {
      const name = p?.name.toLowerCase() ?? "mặt hàng này";
      const error = p ? `${name} chỉ còn ${formatNum(p.stock)} ${p.unit}` : `Không tìm thấy ${name}`;
      return emitSale(id, { exists: true, acked: true, status: "error", error });
    }
    const price = item.price ?? p.price;
    lines.push({ name: p.name, qty: item.qty, unit: p.unit, price, amount: lineAmount(item.qty, price) });
  }
  for (const item of payload.items) {
    const p = products.find((x) => x.id === item.productId);
    if (p) p.stock = Math.round((p.stock - item.qty) * 1000) / 1000;
  }
  const total = lines.reduce((s, l) => s + l.amount, 0);
  today = { ...today, orders: today.orders + 1, revenue: today.revenue + (payload.debt ? 0 : total) };
  productListeners.forEach((cb) => cb(products.map((p) => ({ ...p }))));
  todayListeners.forEach((cb) => cb(today));
  emitSale(id, {
    exists: true,
    acked: true,
    status: "done",
    receipt: { saleId: `HD${String(today.orders).padStart(4, "0")}`, total, lines },
  });
}

export const demoBackend: PosBackend = {
  subscribeProducts(onData) {
    productListeners.add(onData);
    const t = setTimeout(() => onData(products.map((p) => ({ ...p }))), 300);
    return () => {
      clearTimeout(t);
      productListeners.delete(onData);
    };
  },

  subscribeToday(onData) {
    todayListeners.add(onData);
    const t = setTimeout(() => onData(today), 300);
    return () => {
      clearTimeout(t);
      todayListeners.delete(onData);
    };
  },

  async sendSale(clientId, payload) {
    if (sales.has(clientId)) throw Object.assign(new Error("permission-denied"), { code: "permission-denied" });
    emitSale(clientId, { exists: true, acked: false, status: "pending" });
    setTimeout(() => emitSale(clientId, { exists: true, acked: true, status: "pending" }), 700);
    setTimeout(() => processSale(clientId, payload), 2200);
  },

  async saleExists(clientId) {
    return sales.has(clientId);
  },

  subscribeSale(clientId, onData) {
    let set = saleListeners.get(clientId);
    if (!set) saleListeners.set(clientId, (set = new Set()));
    set.add(onData);
    const current = sales.get(clientId);
    if (current) onData(current);
    return () => set.delete(onData);
  },
};
