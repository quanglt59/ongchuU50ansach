// Dữ liệu giả để xem thử giao diện /banhang khi chạy `next dev` với NEXT_PUBLIC_POS_DEMO=1.
// Không bao giờ được dùng ở bản production (xem isPosDemo trong backend.ts).
import type { PosBackend } from "./backend";
import { defaultPrice, formatNum, formatQty, lineAmount } from "./qty";
import { startOfTodayMs } from "./time";
import type { BasketItem, BasketTemplate, PosProduct, PosToday, ReceiptLine, SaleDoc, SalePayload, SaleSnapshot } from "./types";

const p = (
  id: string,
  name: string,
  unit: string,
  price: number,
  category: "tuoi" | "kho",
  extra: Partial<PosProduct> = {}
): PosProduct => ({ id, name, unit, price, stock: 10, category, subUnit: null, per: 1, subPrice: null, ...extra });

const products: PosProduct[] = [
  p("rau-cai-meo", "Rau cải mèo", "kg", 45000, "tuoi"),
  p("mang-tuoi", "Măng tươi", "kg", 60000, "tuoi"),
  p("thit-lon-man", "Thịt lợn mán", "kg", 220000, "tuoi"),
  p("ca-suoi-tuoi", "Cá suối tươi", "kg", 180000, "tuoi"),
  p("trung-ga-doi", "Trứng gà đồi", "chục", 70000, "tuoi"),
  p("nam-huong", "Nấm hương khô", "kg", 450000, "kho"),
  p("moc-nhi", "Mộc nhĩ rừng", "kg", 260000, "kho"),
  p("mang-kho", "Măng khô Tây Bắc", "kg", 360000, "kho"),
  p("trau-gac-bep", "Thịt trâu gác bếp", "kg", 850000, "kho"),
  p("lap-xuong", "Lạp xưởng gác bếp", "kg", 640000, "kho"),
  p("mac-khen", "Hạt mắc khén", "kg", 900000, "kho"),
  p("gao-nep", "Gạo nếp nương", "kg", 55000, "kho"),
  p("cao-ngua", "Cao ngựa", "g", 12000, "kho"),
  p("nhung-huou", "Nhung hươu", "g", 30000, "kho"),
  p("mat-ong", "Mật ong rừng nguyên chất", "lít", 500000, "kho"),
  p("ruou-ngo", "Rượu ngô Bắc Hà", "chai", 150000, "kho"),
  p("ruou-men-la", "Rượu men lá", "thùng", 1200000, "kho", { subUnit: "chai", per: 12, subPrice: 110000 }),
  p("cham-cheo", "Chẩm chéo", "chai", 45000, "kho"),
  p("ca-kho-het", "Cá suối khô", "kg", 750000, "kho", { stock: 0 }),
];

const NOW = Date.now();
const ago = (min: number) => NOW - min * 60000;

const demoLine = (name: string, qtyText: string, qty: number, unit: string, price: number): ReceiptLine => ({
  name,
  qty,
  unit,
  qtyText,
  price,
  amount: lineAmount(qty, price),
});

const salesList: SaleDoc[] = [
  {
    id: "seed-0",
    saleId: "0998",
    total: 0,
    paid: false,
    markPaid: false,
    customer: "Anh Hùng",
    phone: "0912345678",
    doneAtMs: ago(60 * 27),
    createdAtMs: ago(60 * 27),
    lines: [demoLine("Thịt trâu gác bếp", "1 kg", 1, "kg", 850000)],
  },
  {
    id: "seed-3",
    saleId: "1003",
    total: 0,
    paid: false,
    markPaid: false,
    customer: "Chị Lan",
    phone: "0987654321",
    doneAtMs: ago(18),
    createdAtMs: ago(18),
    lines: [demoLine("Nấm hương khô", "500g", 0.5, "kg", 450000), demoLine("Mộc nhĩ rừng", "300g", 0.3, "kg", 260000)],
  },
  {
    id: "seed-2",
    saleId: "1002",
    total: 0,
    paid: true,
    markPaid: false,
    customer: "Khách 02",
    phone: null,
    doneAtMs: ago(75),
    createdAtMs: ago(75),
    lines: [demoLine("Rượu men lá", "1 thùng", 1, "thùng", 1200000), demoLine("Cao ngựa", "20g", 20, "g", 12000)],
  },
  {
    id: "seed-1",
    saleId: "1001",
    total: 0,
    paid: true,
    markPaid: false,
    customer: "Khách 01",
    phone: null,
    doneAtMs: ago(140),
    createdAtMs: ago(140),
    lines: [demoLine("Thịt lợn mán", "1,5 kg", 1.5, "kg", 220000)],
  },
];
for (const s of salesList) s.total = s.lines.reduce((sum, l) => sum + l.amount, 0);

let today: PosToday = { dateKey: null, orders: 3, revenue: 1_530_000, unpaidOrders: 1, owing: 308_000 };
const todayListeners = new Set<(t: PosToday | null) => void>();
const productListeners = new Set<(list: PosProduct[]) => void>();
const listListeners = new Set<(list: SaleDoc[]) => void>();
let baskets: BasketTemplate[] = [
  {
    id: "demo-gio-1",
    name: "Giỏ quà Tết Đồng Xanh",
    items: [
      { productId: "mat-ong", name: "Mật ong rừng nguyên chất", unit: "lít", qty: 1 },
      { productId: "nam-huong", name: "Nấm hương khô", unit: "kg", qty: 0.3 },
      { productId: "moc-nhi", name: "Mộc nhĩ rừng", unit: "kg", qty: 0.2 },
      { productId: "ruou-ngo", name: "Rượu ngô Bắc Hà", unit: "chai", qty: 1 },
    ],
  },
];
const basketListeners = new Set<(b: BasketTemplate[]) => void>();
const emitBaskets = () => basketListeners.forEach((cb) => cb(baskets.map((b) => ({ ...b, items: [...b.items] }))));
const sales = new Map<string, SaleSnapshot>();
const saleListeners = new Map<string, Set<(s: SaleSnapshot) => void>>();

const emitToday = () => todayListeners.forEach((cb) => cb({ ...today }));
const todaySales = () => salesList.filter((s) => (s.createdAtMs ?? 0) >= startOfTodayMs()).map((s) => ({ ...s }));
const unpaidSales = () => salesList.filter((s) => !s.paid && !s.cancelled).map((s) => ({ ...s }));
const unpaidListeners = new Set<(list: SaleDoc[]) => void>();
const emitList = () => {
  listListeners.forEach((cb) => cb(todaySales()));
  unpaidListeners.forEach((cb) => cb(unpaidSales()));
};

function emitSale(id: string, snap: SaleSnapshot) {
  sales.set(id, snap);
  saleListeners.get(id)?.forEach((cb) => cb(snap));
}

function processSale(id: string, payload: SalePayload) {
  const lines: ReceiptLine[] = [];
  for (const item of payload.items) {
    const product = products.find((x) => x.id === item.productId);
    if (!product) {
      return emitSale(id, { exists: true, acked: true, status: "error", error: "Không tìm thấy mặt hàng này." });
    }
    // Giả lập lỗi quá tồn: bán trên 90 đơn vị một lần.
    if (item.qty > 90 && item.unit !== "g") {
      const error = `${product.name.toLowerCase()} chỉ còn ${formatNum(2.5)} ${product.unit}`;
      return emitSale(id, { exists: true, acked: true, status: "error", error });
    }
    const unit = item.unit ?? product.unit;
    const price = item.price ?? defaultPrice(product, unit);
    lines.push({
      name: product.name,
      qty: item.qty,
      unit,
      qtyText: formatQty(item.qty, unit),
      price,
      amount: lineAmount(item.qty, price),
      ...(item.basket ? { basket: { name: item.basket.name, key: item.basket.key } } : {}),
    });
  }
  const total = lines.reduce((sum, l) => sum + l.amount, 0);
  const doc: SaleDoc = {
    id,
    saleId: String(1000 + salesList.length + 1),
    total,
    paid: payload.paid,
    markPaid: false,
    customer: payload.customer,
    phone: payload.phone,
    doneAtMs: Date.now(),
    createdAtMs: Date.now(),
    lines,
  };
  salesList.unshift(doc);
  today = {
    ...today,
    orders: today.orders + 1,
    revenue: today.revenue + (payload.paid ? total : 0),
    unpaidOrders: today.unpaidOrders + (payload.paid ? 0 : 1),
    owing: today.owing + (payload.paid ? 0 : total),
  };
  emitToday();
  emitList();
  emitSale(id, { exists: true, acked: true, status: "done", receipt: { ...doc } });
}

export const demoBackend: PosBackend = {
  subscribeProducts(onData) {
    productListeners.add(onData);
    const t = setTimeout(() => onData(products.map((x) => ({ ...x }))), 300);
    return () => {
      clearTimeout(t);
      productListeners.delete(onData);
    };
  },

  subscribeToday(onData) {
    todayListeners.add(onData);
    const t = setTimeout(() => onData({ ...today }), 300);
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

  subscribeTodaySales(onData) {
    listListeners.add(onData);
    const t = setTimeout(() => onData(todaySales()), 300);
    return () => {
      clearTimeout(t);
      listListeners.delete(onData);
    };
  },

  subscribeUnpaidSales(onData) {
    unpaidListeners.add(onData);
    const t = setTimeout(() => onData(unpaidSales()), 300);
    return () => {
      clearTimeout(t);
      unpaidListeners.delete(onData);
    };
  },

  async markPaid(saleId) {
    const doc = salesList.find((s) => s.id === saleId);
    if (!doc || doc.paid) return;
    doc.markPaid = true;
    emitList();
    emitSale(saleId, { exists: true, acked: true, status: "done", receipt: { ...doc } });
    // Bot xác nhận sau một lúc: đặt paid=true và cộng vào doanh thu.
    setTimeout(() => {
      doc.paid = true;
      today = {
        ...today,
        revenue: today.revenue + doc.total,
        unpaidOrders: Math.max(0, today.unpaidOrders - 1),
        owing: Math.max(0, today.owing - doc.total),
      };
      emitToday();
      emitList();
      emitSale(saleId, { exists: true, acked: true, status: "done", receipt: { ...doc } });
    }, 1800);
  },

  subscribeBaskets(onData) {
    basketListeners.add(onData);
    const t = setTimeout(() => onData(baskets.map((b) => ({ ...b, items: [...b.items] }))), 300);
    return () => {
      clearTimeout(t);
      basketListeners.delete(onData);
    };
  },

  async saveBasket(b) {
    const next: BasketTemplate = { id: b.id, name: b.name, items: b.items.map((i: BasketItem) => ({ ...i })) };
    baskets = baskets.some((x) => x.id === b.id) ? baskets.map((x) => (x.id === b.id ? next : x)) : [...baskets, next];
    emitBaskets();
  },

  async deleteBasket(id) {
    baskets = baskets.filter((x) => x.id !== id);
    emitBaskets();
  },

  async requestCancel(saleId, reason, retry) {
    const doc = salesList.find((s) => s.id === saleId);
    if (!doc || doc.cancelled) return;
    doc.cancelRequested = true;
    doc.cancelReason = reason;
    if (retry) doc.cancelError = null;
    emitList();
    emitSale(saleId, { exists: true, acked: true, status: "done", receipt: { ...doc } });
    // Chỉ để thử giao diện: lý do có chữ "lỗi" thì bot báo không hủy được ở lần đầu.
    if (!retry && reason.toLowerCase().includes("lỗi")) {
      setTimeout(() => {
        doc.cancelError = "Không tìm thấy lô hàng để hoàn kho.";
        emitList();
        emitSale(saleId, { exists: true, acked: true, status: "done", receipt: { ...doc } });
      }, 1500);
      return;
    }
    // Bot hủy sau một lúc: hoàn kho, đặt status "cancelled".
    setTimeout(() => {
      doc.cancelled = true;
      doc.refunded = doc.paid;
      emitList();
      emitSale(saleId, { exists: true, acked: true, status: "done", receipt: { ...doc } });
    }, 1800);
  },
};
