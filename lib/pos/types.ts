// Kiểu dữ liệu của trang bán hàng /banhang. Tên field khớp hợp đồng với bot Telegram.

export type PosCategory = "tuoi" | "kho";

/** Document trong collection pos_products (bot ghi, web chỉ đọc). */
export interface PosProduct {
  id: string;
  /** Hiển thị đúng như bot gửi, web không đổi chữ hoa/thường. */
  name: string;
  /** Đơn vị chính: "kg" | "g" | "lít" | "chai" | "thùng"... */
  unit: string;
  /** Giá bán mặc định MỖI đơn vị chính, số nguyên đồng (hàng "g" thì là giá mỗi gam). */
  price: number;
  /** Tồn kho. Chỉ dùng để ẩn hàng hết, KHÔNG hiển thị ở bất kỳ đâu. */
  stock: number;
  category: PosCategory;
  /** Đơn vị lẻ của hàng đóng thùng (ví dụ "chai"); null nếu không có. */
  subUnit: string | null;
  /** 1 đơn vị chính = bao nhiêu subUnit (1 thùng = per chai). */
  per: number;
  /** Giá mỗi subUnit; null nếu không có. */
  subPrice: number | null;
}

/** Document pos_state/today (bot ghi, web chỉ đọc). */
export interface PosToday {
  /** Ngày dạng YYYY-MM-DD (giờ Việt Nam) nếu đọc được, để biết số liệu có phải của hôm nay không. */
  dateKey: string | null;
  orders: number;
  /** Chỉ tiền ĐÃ thu. */
  revenue: number;
  unpaidOrders: number;
  /** Tiền chưa thu. */
  owing: number;
}

/** Một dòng trong giỏ, lưu trong trình duyệt. Một hàng có thể có 2 dòng (thùng và chai lẻ). */
/** Một lần bán giỏ quà: id mẫu giỏ, tên giỏ và khóa riêng của lần bán này (hai giỏ cùng mẫu trong một đơn là hai nhóm). */
export interface BasketRef {
  id: string;
  name: string;
  key: string;
}

export interface CartLine {
  productId: string;
  /** Tên lúc thêm, chỉ để hiển thị khi hàng không còn trong danh sách. */
  name: string;
  /** Đơn vị của DÒNG này (đơn vị chính hoặc subUnit). */
  unit: string;
  qty: number;
  /** Giá do người bán sửa, tính theo đơn vị của dòng; null nghĩa là dùng giá mặc định. */
  price: number | null;
  /** Dòng này thuộc một giỏ quà (không có nghĩa là hàng lẻ). */
  group?: BasketRef;
}

export interface CartState {
  lines: CartLine[];
  customer: string;
  /** Số điện thoại khách (không bắt buộc), chỉ gồm chữ số hoặc dấu +. */
  phone: string;
  /** Khách đã trả ngay lúc tạo đơn. */
  paid: boolean;
  /** Ghi nợ lâu dài, bắt buộc có tên khách. */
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
  /** Hàng không còn trong pos_products (hết hàng hoặc bị gỡ). */
  missing: boolean;
}

export interface SaleItemPayload {
  productId: string;
  qty: number;
  unit?: string;
  price: number | null;
  /** Món này thuộc giỏ quà nào (bot ghi lại vào dòng hóa đơn để gom nhóm). */
  basket?: BasketRef;
}

/** Nội dung gửi lên pos_sales (chưa gồm status và createdAt do web thêm lúc ghi). */
export interface SalePayload {
  createdBy: string;
  /** Tên khách; để trống thì web tự đặt ("Khách 01"), nên luôn có giá trị. */
  customer: string | null;
  /** Số điện thoại khách; null nếu bỏ trống. */
  phone: string | null;
  paid: boolean;
  debt: boolean;
  items: SaleItemPayload[];
}

export interface ReceiptLine {
  name: string;
  qty: number;
  unit: string;
  /** Chuỗi số lượng bot đã định dạng sẵn ("200g", "2 thùng"...). */
  qtyText: string;
  price: number;
  amount: number;
  /** Mã hàng (bot ghi thêm); có thì "hủy và nhập lại" khớp chính xác, không có thì khớp theo tên. */
  productId?: string;
  /** Dòng thuộc giỏ quà nào (bot chép từ items[].basket). */
  basket?: { name: string; key: string };
}

/** Hóa đơn đã được bot ghi (doc pos_sales có status "done"). */
export interface SaleDoc {
  /** Id của doc (= clientId). */
  id: string;
  /** Số hóa đơn do bot cấp. */
  saleId: string;
  total: number;
  paid: boolean;
  /** Web đã gửi yêu cầu "khách đã thanh toán", đang chờ bot xác nhận. */
  markPaid: boolean;
  customer: string | null;
  phone: string | null;
  /** Thời điểm bot ghi xong (mili giây), có thể null. */
  doneAtMs: number | null;
  createdAtMs: number | null;
  lines: ReceiptLine[];
  /** Bot đã hủy hóa đơn (status "cancelled"): không tính vào tiền bán, lợi nhuận, tiền nợ. */
  cancelled?: boolean;
  /** Đã gửi yêu cầu hủy, đang chờ bot xử lý. */
  cancelRequested?: boolean;
  cancelReason?: string | null;
  /** Bot không hủy được (ví dụ không tìm thấy lô): lý do tiếng Việt; có thì web cho thử hủy lại. */
  cancelError?: string | null;
  /** Hóa đơn đã thanh toán lúc bị hủy: cần hoàn tiền cho khách. */
  refunded?: boolean;
}

/** Trạng thái một doc pos_sales khi web lắng nghe. */
export interface SaleSnapshot {
  exists: boolean;
  /** true khi máy chủ Firestore đã nhận ghi (không còn ghi chờ gửi). */
  acked: boolean;
  status: "pending" | "done" | "error";
  receipt?: SaleDoc;
  error?: string;
}

/** Giá vốn một hóa đơn, bot ghi ở pos_costs/<id hóa đơn>. Chỉ admin đọc được. */
export interface SaleCost {
  /** Tổng giá vốn (đồng); null nếu có mặt hàng chưa có giá nhập. */
  cost: number | null;
  /** Cùng thứ tự và cùng tên với lines của hóa đơn. */
  lines: { name: string; cost: number | null }[];
}

/** Một món trong mẫu giỏ quà. */
export interface BasketItem {
  productId: string;
  name: string;
  unit: string;
  qty: number;
}

/** Mẫu giỏ quà đã lưu (pos_baskets). */
export interface BasketTemplate {
  id: string;
  name: string;
  items: BasketItem[];
}
