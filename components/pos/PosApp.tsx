"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Lock, Receipt, Search, ShoppingCart, WifiOff } from "lucide-react";
import BasketSheet from "./BasketSheet";
import BasketTab from "./BasketTab";
import CartSheet from "./CartSheet";
import InvoicesSheet from "./InvoicesSheet";
import PadSheet, { type UnitTab } from "./PadSheet";
import SaleOverlay, { type SaleView } from "./SaleOverlay";
import { usePosCart } from "./usePosCart";
import { formatVND } from "@/lib/format";
import { usePosAuth } from "@/lib/pos/auth";
import { backend, todayKey } from "@/lib/pos/backend";
import {
  defaultPrice,
  formatNum,
  formatQty,
  lineAmount,
  lineKey,
  normalizeText,
  presetsFor,
  presetsForLine,
  roundQty,
  stepOf,
  subUnitLabel,
} from "@/lib/pos/qty";
import { owingOf, rangeFor, summarize } from "@/lib/pos/report";
import type { BasketItem, BasketRef, BasketTemplate, CartLine, LineView, PosCategory, PosProduct, SaleDoc, SalePayload } from "@/lib/pos/types";

const PENDING_KEY = "pos-pending-v1";
const CUSTOMERS_KEY = "pos-customers-v1";
const GUEST_KEY = "pos-guest-v1";

// Các đơn đã gửi trong phiên này, để không gửi lại khi React chạy lại effect.
const sentThisSession = new Set<string>();

interface SaleUi {
  clientId: string;
  payload: SalePayload;
  phase: "sending" | "done" | "error";
  acked: boolean;
  startedAt: number;
  receipt?: SaleDoc;
  error?: string;
}

type PadTarget =
  | { kind: "add"; productId: string }
  | { kind: "qty"; key: string }
  | { kind: "price"; key: string };

type MainTab = PosCategory | "gio";

const TABS: { id: MainTab; label: string }[] = [
  { id: "tuoi", label: "Đồ tươi" },
  { id: "kho", label: "Đồ khô" },
  { id: "gio", label: "Giỏ quà" },
];

// Đọc giờ hiện tại; tách riêng để dùng được trong hàm xử lý sự kiện.
function clock(): number {
  return Date.now();
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function newClientId(): string {
  const c = globalThis.crypto;
  if (typeof c.randomUUID === "function") return c.randomUUID();
  const bytes = new Uint8Array(16);
  c.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Đơn đang chờ bot từ lần mở trước (lỡ tắt trang): tiếp tục chờ thay vì để bán trùng.
function readPending(): SaleUi | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = JSON.parse(localStorage.getItem(PENDING_KEY) ?? "null");
    if (raw && typeof raw.clientId === "string" && raw.payload && Array.isArray(raw.payload.items)) {
      // Đơn lưu từ bản cũ chưa có "paid": coi như chưa thanh toán.
      const payload: SalePayload = {
        ...raw.payload,
        paid: raw.payload.paid === true,
        phone: typeof raw.payload.phone === "string" ? raw.payload.phone : null,
      };
      return { clientId: raw.clientId, payload, phase: "sending", acked: false, startedAt: Date.now() };
    }
  } catch {
    // Dữ liệu hỏng: bỏ qua.
  }
  return null;
}

function readCustomers(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOMERS_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function rememberCustomer(name: string | null) {
  if (!name) return;
  try {
    const next = [name, ...readCustomers().filter((c) => c !== name)].slice(0, 30);
    localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(next));
  } catch {
    // Không lưu được thì thôi.
  }
}

// Khách không để tên thì tự đặt "Khách 01", "Khách 02"... đếm lại mỗi ngày (theo từng máy).
function nextGuestName(): string {
  const date = todayKey();
  let n = 0;
  try {
    const raw = JSON.parse(localStorage.getItem(GUEST_KEY) ?? "null");
    if (raw && raw.date === date && Number.isInteger(raw.n)) n = raw.n;
  } catch {
    // Bắt đầu đếm lại từ 1.
  }
  n += 1;
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ date, n }));
  } catch {
    // Không lưu được thì thôi.
  }
  return `Khách ${String(n).padStart(2, "0")}`;
}

const AUTO_NAME = /^Khách \d+$/;
const phoneDigits = (s: string) => s.replace(/[^\d+]/g, "");

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export default function PosApp({ staffName }: { staffName: string }) {
  const { lock } = usePosAuth();
  const cart = usePosCart();
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true
  );

  const [products, setProducts] = useState<PosProduct[] | null>(null);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [todaySales, setTodaySales] = useState<SaleDoc[] | null>(null);
  const [unpaidSales, setUnpaidSales] = useState<SaleDoc[] | null>(null);
  const [dayKey, setDayKey] = useState(todayKey);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<MainTab>("tuoi");
  const [pad, setPad] = useState<PadTarget | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: "error" | "ok" } | null>(null);
  const [baskets, setBaskets] = useState<BasketTemplate[] | null>(null);
  const [basketEditor, setBasketEditor] = useState<{ basket: BasketTemplate | null } | null>(null);
  const [invoicesOpen, setInvoicesOpen] = useState(false);
  const [sale, setSale] = useState<SaleUi | null>(readPending);
  const [recentCustomers, setRecentCustomers] = useState<string[]>(readCustomers);
  const [now, setNow] = useState(() => Date.now());

  useEffect(
    () =>
      backend.subscribeProducts(
        (list) => {
          setProducts(list);
          setProductsError(null);
        },
        (err) => {
          console.error("Không đọc được pos_products:", err);
          const denied = (err as { code?: string })?.code === "permission-denied";
          setProductsError(
            denied
              ? "Tài khoản chưa có quyền xem hàng hóa. Hãy báo chủ cửa hàng."
              : "Không tải được danh sách hàng. Kiểm tra mạng."
          );
        }
      ),
    []
  );

  // Số liệu đầu trang tính từ chính các hóa đơn (pos_sales) bằng cùng công thức với trang admin,
  // nên hai nơi luôn khớp nhau. Qua nửa đêm thì đọc lại cho ngày mới.
  useEffect(() => {
    const t = setInterval(() => setDayKey(todayKey()), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(
    () => backend.subscribeTodaySales(setTodaySales, (err) => console.error("Không đọc được hóa đơn hôm nay:", err)),
    [dayKey]
  );

  useEffect(
    () => backend.subscribeBaskets(setBaskets, (err) => console.error("Không đọc được giỏ quà (pos_baskets):", err)),
    []
  );

  useEffect(
    () => backend.subscribeUnpaidSales(setUnpaidSales, (err) => console.error("Không đọc được hóa đơn chưa thu:", err)),
    []
  );

  const todayTotals = useMemo(
    () => (todaySales ? summarize(todaySales, rangeFor("ngay", dayKey)) : null),
    [todaySales, dayKey]
  );
  const owing = useMemo(() => (unpaidSales ? owingOf(unpaidSales) : null), [unpaidSales]);

  // ---- Gửi đơn và chờ bot trả kết quả ----
  const sendingId = sale?.phase === "sending" ? sale.clientId : null;
  const sendingPayload = sale?.payload;
  const clearCart = cart.clear;

  useEffect(() => {
    if (!sendingId || !sendingPayload) return;
    let alive = true;

    const fail = (message: string) => {
      localStorage.removeItem(PENDING_KEY);
      setSale((cur) => (cur?.clientId === sendingId ? { ...cur, phase: "error", error: message } : cur));
    };

    const unsubscribe = backend.subscribeSale(
      sendingId,
      (snap) => {
        if (!alive) return;
        if (snap.status === "done" && snap.receipt) {
          const receipt = snap.receipt;
          // Đơn đã được ghi: xóa giỏ ngay để tắt trang lúc này cũng không bán trùng.
          localStorage.removeItem(PENDING_KEY);
          clearCart();
          // Tên tự đặt ("Khách 01") không cần nhớ để gợi ý lần sau.
          if (sendingPayload.customer && !AUTO_NAME.test(sendingPayload.customer)) rememberCustomer(sendingPayload.customer);
          setRecentCustomers(readCustomers());
          setSale((cur) => (cur?.clientId === sendingId ? { ...cur, phase: "done", receipt } : cur));
        } else if (snap.status === "error") {
          fail(snap.error ?? "Bot không ghi được đơn này.");
        } else {
          const acked = snap.exists && snap.acked;
          setSale((cur) =>
            cur && cur.clientId === sendingId && cur.phase === "sending" && cur.acked !== acked
              ? { ...cur, acked }
              : cur
          );
        }
      },
      (err) => {
        console.error("Không theo dõi được đơn:", err);
        if (alive) {
          fail("Không theo dõi được trạng thái đơn. Đơn có thể đã được ghi, hãy kiểm tra trên Telegram trước khi bán lại.");
        }
      }
    );

    if (!sentThisSession.has(sendingId)) {
      sentThisSession.add(sendingId);
      backend.sendSale(sendingId, sendingPayload).catch(async (err: unknown) => {
        if (!alive) return;
        const code = (err as { code?: string })?.code;
        if (code === "permission-denied") {
          // Rules chỉ cho tạo mới: bị từ chối vì doc đã có (gửi lại sau khi tải lại trang) thì cứ chờ kết quả.
          try {
            if (await backend.saleExists(sendingId)) return;
          } catch {
            return;
          }
          fail("Tài khoản chưa có quyền ghi đơn bán hàng. Hãy báo chủ cửa hàng.");
        } else {
          fail(`Không gửi được đơn (${code ?? "lỗi không rõ"}). Vui lòng thử lại.`);
        }
      });
    }

    return () => {
      alive = false;
      unsubscribe();
    };
  }, [sendingId, sendingPayload, clearCart]);

  // Sau khi đơn xong, vẫn theo dõi doc để hóa đơn đổi sang "Đã thanh toán" khi bot xác nhận.
  const doneId = sale?.phase === "done" ? sale.clientId : null;
  useEffect(() => {
    if (!doneId) return;
    return backend.subscribeSale(
      doneId,
      (snap) => {
        const receipt = snap.receipt;
        if (snap.status === "done" && receipt) {
          setSale((cur) => (cur?.clientId === doneId && cur.phase === "done" ? { ...cur, receipt } : cur));
        }
      },
      (err) => console.error("Không theo dõi được hóa đơn:", err)
    );
  }, [doneId]);

  const sending = sale?.phase === "sending";
  useEffect(() => {
    if (!sending) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sending]);

  // ---- Dữ liệu hiển thị ----
  const byId = useMemo(() => new Map((products ?? []).map((p) => [p.id, p])), [products]);

  const views: LineView[] = cart.lines.map((line) => {
    const product = byId.get(line.productId);
    const def = product ? defaultPrice(product, line.unit) : null;
    const price = line.price ?? def ?? 0;
    return {
      line,
      product,
      name: product?.name ?? line.name,
      unit: line.unit,
      price,
      overridden: line.price !== null && line.price !== def,
      amount: lineAmount(line.qty, price),
      missing: products !== null && product === undefined,
    };
  });
  const total = views.reduce((sum, v) => sum + v.amount, 0);

  // Chỉ hiện hàng còn tồn (số tồn không bao giờ được hiển thị).
  const sellable = useMemo(
    () => (products ?? []).filter((p) => p.stock > 0).sort((a, b) => a.name.localeCompare(b.name, "vi")),
    [products]
  );
  const counts = useMemo(
    () => ({
      tuoi: sellable.filter((p) => p.category === "tuoi").length,
      kho: sellable.filter((p) => p.category === "kho").length,
      gio: baskets?.length ?? 0,
    }),
    [sellable, baskets]
  );
  const q = normalizeText(query);
  // Đang tìm kiếm thì tìm trong cả hai mục.
  const visible = q ? sellable.filter((p) => normalizeText(p.name).includes(q)) : sellable.filter((p) => p.category === tab);

  const inCartText = (productId: string) =>
    cart.lines
      .filter((l) => l.productId === productId)
      .map((l) => formatQty(l.qty, l.unit))
      .join(" + ");

  let hint = "";
  if (views.some((v) => v.missing)) hint = "Có mặt hàng vừa hết hoặc không còn bán, hãy xóa khỏi giỏ.";
  else if (cart.debt && !cart.customer.trim()) hint = "Nhập tên khách để ghi nợ.";
  else if (cart.phone.trim() && phoneDigits(cart.phone).replace("+", "").length < 8) hint = "Số điện thoại chưa đủ số, hãy sửa hoặc xóa trống.";

  function submit() {
    if (hint || views.length === 0 || sale) return;
    const payload: SalePayload = {
      createdBy: staffName,
      customer: cart.customer.trim() || nextGuestName(),
      phone: phoneDigits(cart.phone) || null,
      paid: cart.paid && !cart.debt,
      debt: cart.debt,
      items: views.map((v) => ({
        productId: v.line.productId,
        qty: roundQty(v.line.qty),
        unit: v.unit,
        price: v.overridden ? v.price : null,
        ...(v.line.group ? { basket: { id: v.line.group.id, name: v.line.group.name, key: v.line.group.key } } : {}),
      })),
    };
    const clientId = newClientId();
    try {
      localStorage.setItem(PENDING_KEY, JSON.stringify({ clientId, payload }));
    } catch {
      // Không lưu được thì vẫn gửi bình thường.
    }
    setCartOpen(false);
    const startedAt = clock();
    setNow(startedAt);
    setSale({ clientId, payload, phase: "sending", acked: false, startedAt });
  }

  const saleView: SaleView | null = !sale
    ? null
    : sale.phase === "sending"
      ? {
          phase: "sending",
          acked: sale.acked,
          waitedSeconds: Math.max(0, Math.floor((now - sale.startedAt) / 1000)),
          online,
        }
      : sale.phase === "done" && sale.receipt
        ? { phase: "done", doc: sale.receipt }
        : { phase: "error", message: sale.error ?? "Bot không ghi được đơn này." };

  function flash(text: string, tone: "error" | "ok", ms = 4000) {
    setNotice({ text, tone });
    setTimeout(() => setNotice(null), ms);
  }

  // Bán cả giỏ quà: thêm từng món của mẫu vào giỏ thành một nhóm, giá mặc định của từng món.
  function sellBasket(b: BasketTemplate) {
    const items: BasketItem[] = [];
    const missing: string[] = [];
    for (const it of b.items) {
      const p = byId.get(it.productId);
      if (!p || p.stock <= 0 || (it.unit !== p.unit && it.unit !== p.subUnit)) {
        missing.push(it.name);
        continue;
      }
      items.push({ productId: p.id, name: p.name, unit: it.unit, qty: it.qty });
    }
    if (items.length === 0) {
      flash(`Giỏ "${b.name}" không bán được: các món bên trong đều hết hoặc không còn trong danh sách.`, "error", 7000);
      return;
    }
    cart.addBasket({ id: b.id, name: b.name, key: `${b.id}#${Date.now().toString(36)}` }, items);
    if (missing.length > 0) flash(`Đã thêm giỏ nhưng thiếu: ${missing.join(", ")} (hết hàng hoặc không còn bán).`, "error", 8000);
    else flash(`Đã thêm "${b.name}" vào đơn`, "ok", 2500);
  }

  // Sửa giá cả giỏ: chia lại giá từng món theo tỉ lệ, dồn phần lệch làm tròn vào món lớn nhất.
  function setBasketTotal(groupKey: string, target: number) {
    const vs = views.filter((v) => v.line.group?.key === groupKey && v.product);
    const sum = vs.reduce((a, v) => a + v.amount, 0);
    if (vs.length === 0 || sum <= 0 || !Number.isFinite(target) || target < 0) return;
    const k = target / sum;
    const prices = vs.map((v) => Math.max(0, Math.round(v.price * k)));
    const amounts = vs.map((v, i) => lineAmount(v.line.qty, prices[i]));
    const drift = target - amounts.reduce((a, b) => a + b, 0);
    if (drift !== 0) {
      let big = 0;
      amounts.forEach((a, i) => {
        if (a > amounts[big]) big = i;
      });
      prices[big] = Math.max(0, prices[big] + Math.round(drift / vs[big].line.qty));
    }
    cart.setPrices(
      vs.map((v, i) => ({
        key: lineKey(v.line.productId, v.line.unit, groupKey),
        price: prices[i] === defaultPrice(v.product!, v.unit) ? null : prices[i],
      }))
    );
  }

  async function saveBasket(b: { id: string | null; name: string; items: BasketItem[] }) {
    await backend.saveBasket({ id: b.id ?? newClientId(), name: b.name, items: b.items });
  }

  // "Hủy và nhập lại": đưa các món của hóa đơn cũ vào giỏ để sửa rồi chốt thành hóa đơn mới.
  function reenter(doc: SaleDoc) {
    const byName = new Map((products ?? []).map((p) => [normalizeText(p.name), p]));
    const lines: CartLine[] = [];
    const missing: string[] = [];
    for (const l of doc.lines) {
      const p = (l.productId ? byId.get(l.productId) : undefined) ?? byName.get(normalizeText(l.name));
      // Đơn vị của dòng phải là đơn vị chính hoặc subUnit của hàng, nếu không thì số lượng sẽ sai nghĩa.
      if (!p || (l.unit !== p.unit && l.unit !== p.subUnit)) {
        missing.push(l.name);
        continue;
      }
      const group: BasketRef | undefined = l.basket ? { id: l.basket.key.split("#")[0], name: l.basket.name, key: l.basket.key } : undefined;
      const key = lineKey(p.id, l.unit, group?.key);
      const exist = lines.find((x) => lineKey(x.productId, x.unit, x.group?.key) === key);
      if (exist) {
        exist.qty = roundQty(exist.qty + l.qty);
        continue;
      }
      lines.push({ productId: p.id, name: p.name, unit: l.unit, qty: roundQty(l.qty), price: l.price === defaultPrice(p, l.unit) ? null : l.price, group });
    }
    cart.load({
      lines,
      customer: doc.customer && !AUTO_NAME.test(doc.customer) ? doc.customer : "",
      phone: doc.phone ?? "",
      paid: doc.paid,
      debt: false,
    });
    setSale(null);
    setInvoicesOpen(false);
    setCartOpen(lines.length > 0);
    if (missing.length > 0) {
      flash(`Không tìm thấy trong danh sách hàng: ${missing.join(", ")}. Hãy thêm lại các món này.`, "error", 9000);
    }
  }

  // ---- Bảng nhập số lượng / giá ----
  const addProduct = pad?.kind === "add" ? byId.get(pad.productId) : undefined;
  const editLine = pad && pad.kind !== "add" ? cart.lines.find((l) => lineKey(l.productId, l.unit, l.group?.key) === pad.key) : undefined;
  const editProduct = editLine ? byId.get(editLine.productId) : undefined;
  const editDefault = editLine && editProduct ? defaultPrice(editProduct, editLine.unit) : undefined;

  let addTabs: UnitTab[] | undefined;
  if (addProduct?.subUnit) {
    const hintText = `1 ${addProduct.unit} = ${formatNum(addProduct.per)} ${addProduct.subUnit}`;
    addTabs = [
      {
        unit: addProduct.unit,
        label: cap(addProduct.unit),
        presets: presetsForLine(addProduct, addProduct.unit),
        unitPrice: addProduct.price,
        hint: hintText,
      },
      {
        unit: addProduct.subUnit,
        label: subUnitLabel(addProduct.subUnit),
        presets: presetsForLine(addProduct, addProduct.subUnit),
        unitPrice: addProduct.subPrice ?? 0,
        hint: hintText,
      },
    ];
  }

  return (
    <div className="pos-root fixed inset-0 flex flex-col bg-cream-100 text-brand-900">
      <header className="shrink-0 bg-brand-800 px-4 pb-3 pt-[max(env(safe-area-inset-top),12px)] text-cream-50">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold leading-tight">Bán hàng</h1>
            <p className="truncate text-xs text-brand-200">{staffName}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              aria-label="Hóa đơn hôm nay"
              onClick={() => setInvoicesOpen(true)}
              className="flex h-11 items-center gap-1.5 rounded-full bg-brand-700 px-3.5 text-sm font-bold active:bg-brand-600"
            >
              <Receipt size={20} />
              Hóa đơn
            </button>
            <button
              aria-label="Khóa"
              onClick={() => lock()}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-700 active:bg-brand-600"
            >
              <Lock size={20} />
            </button>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-3 rounded-2xl bg-brand-900/50 px-4 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-brand-200">
              Tiền bán hôm nay
            </p>
            <p className="text-xl font-extrabold tabular-nums">{todayTotals ? formatVND(todayTotals.revenue) : "—"}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-200">
              Chưa thu{owing && owing.orders > 0 ? ` (${owing.orders} đơn)` : ""}
            </p>
            <p className={`text-xl font-extrabold tabular-nums ${owing && owing.amount > 0 ? "text-gold-400" : ""}`}>
              {owing ? formatVND(owing.amount) : "—"}
            </p>
          </div>
        </div>

        <div className="relative mt-2.5">
          <Search size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm mặt hàng..."
            enterKeyHint="search"
            autoComplete="off"
            className="h-12 w-full rounded-2xl bg-cream-50 pl-11 pr-4 text-base text-brand-800 outline-none placeholder:text-brand-400"
          />
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-2xl bg-brand-900/50 p-1" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={!q && tab === t.id}
              onClick={() => {
                setTab(t.id);
                setQuery("");
              }}
              className={`h-11 rounded-xl text-[15px] font-extrabold transition ${
                !q && tab === t.id ? "bg-cream-50 text-brand-800 shadow" : "text-brand-200 active:bg-brand-700"
              }`}
            >
              {t.label}
              <span className="ml-1 text-xs font-bold opacity-70">{products || t.id === "gio" ? counts[t.id] : ""}</span>
            </button>
          ))}
        </div>
      </header>

      {!online && (
        <div className="flex shrink-0 items-center justify-center gap-2 bg-amber-500 px-3 py-1.5 text-sm font-bold text-amber-950">
          <WifiOff size={16} />
          Đang mất mạng. Giỏ hàng vẫn được giữ.
        </div>
      )}

      <main className="flex-1 overflow-y-auto overscroll-contain px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+112px)]">
        {tab === "gio" && !q ? (
          <BasketTab
            baskets={baskets}
            byId={byId}
            onSell={sellBasket}
            onEdit={(b) => setBasketEditor({ basket: b })}
            onCreate={() => setBasketEditor({ basket: null })}
          />
        ) : productsError ? (
          <p className="rounded-2xl bg-red-50 p-4 text-base font-semibold text-red-700">{productsError}</p>
        ) : products === null ? (
          <p className="py-10 text-center text-brand-500">Đang tải hàng hóa...</p>
        ) : visible.length === 0 ? (
          <p className="py-10 text-center text-brand-500">
            {q ? "Không tìm thấy mặt hàng nào." : `Chưa có mặt hàng nào trong mục ${TABS.find((t) => t.id === tab)?.label}.`}
          </p>
        ) : (
          <>
            {q && <p className="mb-2 px-1 text-xs font-semibold text-brand-500">Kết quả tìm trong cả hai mục</p>}
            <ul className="grid grid-cols-2 gap-2.5">
              {visible.map((p) => {
                const inCart = inCartText(p.id);
                return (
                  <li key={p.id}>
                    <button
                      onClick={() => setPad({ kind: "add", productId: p.id })}
                      className={`relative flex min-h-[112px] w-full flex-col justify-between gap-2 rounded-2xl bg-cream-50 p-3 text-left shadow-sm ring-1 transition active:scale-[0.97] active:bg-brand-50 ${
                        inCart ? "ring-2 ring-gold-500" : "ring-brand-100"
                      }`}
                    >
                      <span className={`line-clamp-2 text-[15px] font-bold leading-snug text-brand-800 ${inCart ? "pr-14" : ""}`}>
                        {p.name}
                      </span>
                      <span>
                        <span className="block text-base font-extrabold tabular-nums text-brand-700">
                          {formatVND(p.price)}
                          <span className="text-xs font-semibold text-brand-400">/{p.unit}</span>
                        </span>
                        {p.subUnit && p.subPrice !== null && (
                          <span className="block text-xs font-semibold tabular-nums text-brand-500">
                            {cap(p.subUnit)} lẻ {formatVND(p.subPrice)}/{p.subUnit}
                          </span>
                        )}
                      </span>
                      {inCart && (
                        <span className="absolute right-2 top-2 max-w-[60%] truncate rounded-full bg-gold-500 px-2 py-0.5 text-xs font-extrabold text-brand-900">
                          {inCart}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </main>

      {views.length > 0 && !sale && (
        <div className="pos-rise fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-cream-100 via-cream-100/95 to-transparent px-3 pb-[max(env(safe-area-inset-bottom),12px)] pt-6">
          <button
            onClick={() => setCartOpen(true)}
            className="flex h-16 w-full items-center justify-between gap-3 rounded-2xl bg-brand-700 px-4 text-cream-50 shadow-xl transition active:scale-[0.99] active:bg-brand-800"
          >
            <span className="flex items-center gap-3">
              <span className="relative">
                <ShoppingCart size={28} />
                <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold-500 px-1 text-xs font-extrabold text-brand-900">
                  {views.length}
                </span>
              </span>
              <span className="text-left text-sm font-bold leading-tight">
                Xem giỏ
                <br />
                <span className="font-medium text-brand-200">và chốt đơn</span>
              </span>
            </span>
            <span className="text-2xl font-black tabular-nums">{formatVND(total)}</span>
          </button>
        </div>
      )}

      {cartOpen && !sale && (
        <CartSheet
          views={views}
          total={total}
          customer={cart.customer}
          phone={cart.phone}
          paid={cart.paid}
          debt={cart.debt}
          recentCustomers={recentCustomers}
          hint={hint}
          onClose={() => setCartOpen(false)}
          onEditQty={(key) => setPad({ kind: "qty", key })}
          onEditPrice={(key) => setPad({ kind: "price", key })}
          onStep={(key, dir) => {
            const v = views.find((x) => lineKey(x.line.productId, x.line.unit, x.line.group?.key) === key);
            if (!v) return;
            const step = stepOf(v.unit);
            cart.setQty(key, Math.max(step, roundQty(v.line.qty + dir * step)));
          }}
          onBasketTotal={setBasketTotal}
          onRemoveGroup={(groupKey) => {
            cart.removeGroup(groupKey);
            if (cart.lines.every((l) => l.group?.key === groupKey)) setCartOpen(false);
          }}
          onRemove={(key) => {
            cart.remove(key);
            if (cart.lines.length <= 1) setCartOpen(false);
          }}
          onClear={() => {
            cart.clear();
            setCartOpen(false);
          }}
          onCustomer={cart.setCustomer}
          onPhone={cart.setPhone}
          onPaid={cart.setPaid}
          onDebt={cart.setDebt}
          onSubmit={submit}
        />
      )}

      {pad?.kind === "add" && addProduct && (
        <PadSheet
          key={`add-${addProduct.id}`}
          title={addProduct.name}
          subtitle={
            addProduct.subUnit && addProduct.subPrice !== null
              ? `${formatVND(addProduct.price)}/${addProduct.unit} · ${formatVND(addProduct.subPrice)}/${addProduct.subUnit}`
              : `${formatVND(addProduct.price)}/${addProduct.unit}`
          }
          mode="qty"
          unit={addProduct.unit}
          unitPrice={addProduct.price}
          presets={presetsForLine(addProduct, addProduct.unit)}
          unitTabs={addTabs}
          confirmLabel="Thêm vào giỏ"
          onConfirm={(qty, unit) => {
            cart.add(addProduct.id, addProduct.name, unit, qty);
            setPad(null);
          }}
          onClose={() => setPad(null)}
        />
      )}

      {pad?.kind === "qty" && editLine && (
        <PadSheet
          key={`qty-${pad.key}`}
          title={editProduct?.name ?? editLine.name}
          subtitle="Sửa số lượng"
          mode="qty"
          unit={editLine.unit}
          unitPrice={editLine.price ?? editDefault}
          presets={editProduct ? presetsForLine(editProduct, editLine.unit) : presetsFor(editLine.unit)}
          initial={editLine.qty}
          confirmLabel="Cập nhật"
          onConfirm={(qty) => {
            cart.setQty(pad.key, qty);
            setPad(null);
          }}
          onClose={() => setPad(null)}
        />
      )}

      {pad?.kind === "price" && editLine && (
        <PadSheet
          key={`price-${pad.key}`}
          title={editProduct?.name ?? editLine.name}
          subtitle={`Giá bán mỗi ${editLine.unit}`}
          mode="money"
          initial={editLine.price ?? editDefault}
          confirmLabel="Dùng giá này"
          extra={
            editDefault !== undefined && editLine.price !== null && editLine.price !== editDefault
              ? {
                  label: `Dùng lại giá mặc định (${formatVND(editDefault)})`,
                  onClick: () => {
                    cart.setPrice(pad.key, null);
                    setPad(null);
                  },
                }
              : undefined
          }
          onConfirm={(price) => {
            cart.setPrice(pad.key, editDefault !== undefined && price === editDefault ? null : price);
            setPad(null);
          }}
          onClose={() => setPad(null)}
        />
      )}

      {invoicesOpen && <InvoicesSheet onClose={() => setInvoicesOpen(false)} onReenter={reenter} />}

      {basketEditor && (
        <BasketSheet
          products={sellable}
          basket={basketEditor.basket}
          onSave={saveBasket}
          onDelete={(id) => backend.deleteBasket(id)}
          onClose={() => setBasketEditor(null)}
        />
      )}

      {notice && (
        <div
          role="status"
          onClick={() => setNotice(null)}
          className={`pos-fade fixed inset-x-3 top-[max(env(safe-area-inset-top),12px)] z-[90] rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-xl ${
            notice.tone === "ok" ? "bg-brand-700" : "bg-red-600"
          }`}
        >
          {notice.text}
        </div>
      )}

      {saleView && (
        <SaleOverlay
          view={saleView}
          onNewSale={() => setSale(null)}
          onReenter={reenter}
          onBackToCart={() => {
            setSale(null);
            setCartOpen(true);
          }}
        />
      )}
    </div>
  );
}
