// Kiểu dữ liệu của trang bán hàng /banhang. Tên field khớp hợp đồng với bot Telegram.

/** Document trong collection pos_products (bot ghi, web chỉ đọc). */
export interface PosProduct {
  id: string;
  name: string;
  unit: string;
  /** Giá bán mặc định theo đơn vị, số nguyên đồng. */
  price: number;
  /** Tồn hiện tại theo đơn vị của hàng. */
  stock: number;
}

/** Document pos_state/today (bot ghi, web chỉ đọc). */
export interface PosToday {
  /** Ngày dạng YYYY-MM-DD (giờ Việt Nam) nếu đọc được, để biết số liệu có phải của hôm nay không. */
  dateKey: string | null;
  orders: number;
  revenue: number;
}

/** Một dòng trong giỏ, lưu trong trình duyệt. */
export interface CartLine {
  productId: string;
  /** Tên và đơn vị lúc thêm, chỉ để hiển thị khi hàng không còn trong danh sách. */
  name: string;
  unit: string;
  qty: number;
  /** Giá do người bán sửa; null nghĩa là dùng giá mặc định. */
  price: number | null;
}

export interface CartState {
  lines: CartLine[];
  customer: string;
  debt: boolean;
}

/** Dòng hiển thị trong giỏ, đã ghép với dữ liệu hàng hoá hiện tại. */
export interface LineView {
  line: CartLine;
  product: PosProduct | undefined;
  name: string;
  unit: string;
  price: number;
  overridden: boolean;
  amount: number;
  /** Số lượng vượt tồn kho (chỉ cảnh báo, bot mới là nơi quyết định). */
  overStock: boolean;
  /** Hàng không còn trong pos_products. */
  missing: boolean;
}

export interface SaleItemPayload {
  productId: string;
  qty: number;
  price: number | null;
}

/** Nội dung gửi lên pos_sales (chưa gồm status và createdAt do web thêm lúc ghi). */
export interface SalePayload {
  createdBy: string;
  customer: string | null;
  debt: boolean;
  items: SaleItemPayload[];
}

export interface ReceiptLine {
  name: string;
  qty: number;
  unit: string;
  price: number;
  amount: number;
}

export interface Receipt {
  saleId: string;
  total: number;
  lines: ReceiptLine[];
}

/** Trạng thái một doc pos_sales khi web lắng nghe. */
export interface SaleSnapshot {
  exists: boolean;
  /** true khi máy chủ Firestore đã nhận ghi (không còn ghi chờ gửi). */
  acked: boolean;
  status: "pending" | "done" | "error";
  receipt?: Receipt;
  error?: string;
}
