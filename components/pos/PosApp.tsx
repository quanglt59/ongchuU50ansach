"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Lock, Search, ShoppingCart, WifiOff } from "lucide-react";
import CartSheet from "./CartSheet";
import PadSheet from "./PadSheet";
import SaleOverlay, { type SaleView } from "./SaleOverlay";
import { usePosCart } from "./usePosCart";
import { formatVND } from "@/lib/format";
import { usePosAuth } from "@/lib/pos/auth";
import { backend, todayKey } from "@/lib/pos/backend";
import { formatQty, lineAmount, normalizeText, presetsFor, roundQty, stepOf } from "@/lib/pos/qty";
import type { LineView, PosProduct, PosToday, Receipt, SalePayload } from "@/lib/pos/types";

const PENDING_KEY = "pos-pending-v1";
const CUSTOMERS_KEY = "pos-customers-v1";

// Các đơn đã gửi trong phiên này, để không gửi lại khi React chạy lại effect.
const sentThisSession = new Set<string>();

interface SaleUi {
  clientId: string;
  payload: SalePayload;
  phase: "sending" | "done" | "error";
  acked: boolean;
  startedAt: number;
  receipt?: Receipt;
  error?: string;
}

type PadTarget =
  | { kind: "add"; productId: string }
  | { kind: "qty"; productId: string }
  | { kind: "price"; productId: string };

// Đọc giờ hiện tại; tách riêng để dùng được trong hàm xử lý sự kiện.
function clock(): number {
  return Date.now();
}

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
      return { clientId: raw.clientId, payload: raw.payload, phase: "sending", acked: false, startedAt: Date.now() };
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
  const [today, setToday] = useState<PosToday | null>(null);
  const [query, setQuery] = useState("");
  const [pad, setPad] = useState<PadTarget | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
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

  useEffect(
    () =>
      backend.subscribeToday(setToday, (err) => console.error("Không đọc được pos_state/today:", err)),
    []
  );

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
          rememberCustomer(sendingPayload.customer);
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
    const unit = product?.unit ?? line.unit;
    const price = line.price ?? product?.price ?? 0;
    return {
      line,
      product,
      name: product?.name ?? line.name,
      unit,
      price,
      overridden: line.price !== null && line.price !== product?.price,
      amount: lineAmount(line.qty, price),
      overStock: product !== undefined && line.qty > product.stock,
      missing: products !== null && product === undefined,
    };
  });
  const total = views.reduce((sum, v) => sum + v.amount, 0);
  const qtyOf = (id: string) => cart.lines.find((l) => l.productId === id)?.qty ?? 0;

  const visible = useMemo(() => {
    const q = normalizeText(query);
    return (products ?? [])
      .filter((p) => p.stock > 0 && (!q || normalizeText(p.name).includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  }, [products, query]);

  let hint = "";
  if (views.some((v) => v.missing)) hint = "Có mặt hàng không còn trong kho, hãy xóa khỏi giỏ.";
  else if (cart.debt && !cart.customer.trim()) hint = "Nhập tên khách để ghi nợ.";

  function submit() {
    if (hint || views.length === 0 || sale) return;
    const payload: SalePayload = {
      createdBy: staffName,
      customer: cart.customer.trim() || null,
      debt: cart.debt,
      items: views.map((v) => ({
        productId: v.line.productId,
        qty: roundQty(v.line.qty),
        price: v.overridden ? v.price : null,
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
        ? { phase: "done", receipt: sale.receipt, customer: sale.payload.customer, debt: sale.payload.debt }
        : { phase: "error", message: sale.error ?? "Bot không ghi được đơn này." };

  // ---- Giao diện ----
  const stale = today?.dateKey != null && today.dateKey !== todayKey();
  const padProduct = pad ? byId.get(pad.productId) : undefined;
  const padLine = pad ? cart.lines.find((l) => l.productId === pad.productId) : undefined;

  return (
    <div className="pos-root fixed inset-0 flex flex-col bg-cream-100 text-brand-900">
      <header className="shrink-0 bg-brand-800 px-4 pb-3 pt-[max(env(safe-area-inset-top),12px)] text-cream-50">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold leading-tight">Bán hàng</h1>
            <p className="truncate text-xs text-brand-200">{staffName}</p>
          </div>
          <button
            aria-label="Khóa"
            onClick={() => lock()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-700 active:bg-brand-600"
          >
            <Lock size={20} />
          </button>
        </div>

        <div className="mt-2.5 flex items-center justify-between rounded-2xl bg-brand-900/50 px-4 py-2.5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-200">
              {stale ? `Ngày ${today?.dateKey?.split("-").reverse().slice(0, 2).join("/")}` : "Doanh thu hôm nay"}
            </p>
            <p className="text-xl font-extrabold tabular-nums">{today ? formatVND(today.revenue) : "—"}</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-200">Số đơn</p>
            <p className="text-xl font-extrabold tabular-nums">{today ? today.orders : "—"}</p>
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
      </header>

      {!online && (
        <div className="flex shrink-0 items-center justify-center gap-2 bg-amber-500 px-3 py-1.5 text-sm font-bold text-amber-950">
          <WifiOff size={16} />
          Đang mất mạng. Giỏ hàng vẫn được giữ.
        </div>
      )}

      <main className="flex-1 overflow-y-auto overscroll-contain px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+112px)]">
        {productsError ? (
          <p className="rounded-2xl bg-red-50 p-4 text-base font-semibold text-red-700">{productsError}</p>
        ) : products === null ? (
          <p className="py-10 text-center text-brand-500">Đang tải hàng hóa...</p>
        ) : visible.length === 0 ? (
          <p className="py-10 text-center text-brand-500">
            {query ? "Không tìm thấy mặt hàng nào." : "Chưa có mặt hàng nào còn tồn kho."}
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-2.5">
            {visible.map((p) => {
              const inCart = qtyOf(p.id);
              return (
                <li key={p.id}>
                  <button
                    onClick={() => setPad({ kind: "add", productId: p.id })}
                    className={`relative flex min-h-[112px] w-full flex-col justify-between rounded-2xl bg-cream-50 p-3 text-left shadow-sm ring-1 transition active:scale-[0.97] active:bg-brand-50 ${
                      inCart > 0 ? "ring-2 ring-gold-500" : "ring-brand-100"
                    }`}
                  >
                    <span
                      className={`line-clamp-2 text-[15px] font-bold leading-snug text-brand-800 ${inCart > 0 ? "pr-14" : ""}`}
                    >
                      {p.name}
                    </span>
                    <span>
                      <span className="block text-base font-extrabold tabular-nums text-brand-700">
                        {formatVND(p.price)}
                        <span className="text-xs font-semibold text-brand-400">/{p.unit}</span>
                      </span>
                      <span className="block text-xs text-brand-500">Còn {formatQty(p.stock, p.unit)}</span>
                    </span>
                    {inCart > 0 && (
                      <span className="absolute right-2 top-2 rounded-full bg-gold-500 px-2 py-0.5 text-xs font-extrabold text-brand-900">
                        {formatQty(inCart, p.unit)}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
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
          debt={cart.debt}
          recentCustomers={recentCustomers}
          hint={hint}
          onClose={() => setCartOpen(false)}
          onEditQty={(id) => setPad({ kind: "qty", productId: id })}
          onEditPrice={(id) => setPad({ kind: "price", productId: id })}
          onStep={(id, dir) => {
            const v = views.find((x) => x.line.productId === id);
            if (!v) return;
            const step = stepOf(v.unit);
            cart.setQty(id, Math.max(step, roundQty(v.line.qty + dir * step)));
          }}
          onRemove={(id) => {
            cart.remove(id);
            if (cart.lines.length <= 1) setCartOpen(false);
          }}
          onClear={() => {
            cart.clear();
            setCartOpen(false);
          }}
          onCustomer={cart.setCustomer}
          onDebt={cart.setDebt}
          onSubmit={submit}
        />
      )}

      {pad?.kind === "add" && padProduct && (
        <PadSheet
          key={`add-${padProduct.id}`}
          title={padProduct.name}
          subtitle={`${formatVND(padProduct.price)}/${padProduct.unit} · Còn ${formatQty(padProduct.stock, padProduct.unit)}`}
          mode="qty"
          unit={padProduct.unit}
          unitPrice={padProduct.price}
          presets={presetsFor(padProduct.unit)}
          confirmLabel="Thêm vào giỏ"
          onConfirm={(qty) => {
            cart.add(padProduct, qty);
            setPad(null);
          }}
          onClose={() => setPad(null)}
        />
      )}

      {pad?.kind === "qty" && padLine && (
        <PadSheet
          key={`qty-${padLine.productId}`}
          title={padProduct?.name ?? padLine.name}
          subtitle="Sửa số lượng"
          mode="qty"
          unit={padProduct?.unit ?? padLine.unit}
          unitPrice={padLine.price ?? padProduct?.price}
          presets={presetsFor(padProduct?.unit ?? padLine.unit)}
          initial={padLine.qty}
          confirmLabel="Cập nhật"
          onConfirm={(qty) => {
            cart.setQty(padLine.productId, qty);
            setPad(null);
          }}
          onClose={() => setPad(null)}
        />
      )}

      {pad?.kind === "price" && padLine && (
        <PadSheet
          key={`price-${padLine.productId}`}
          title={padProduct?.name ?? padLine.name}
          subtitle={`Giá bán mỗi ${padProduct?.unit ?? padLine.unit}`}
          mode="money"
          initial={padLine.price ?? padProduct?.price}
          confirmLabel="Dùng giá này"
          extra={
            padProduct && padLine.price !== null && padLine.price !== padProduct.price
              ? {
                  label: `Dùng lại giá mặc định (${formatVND(padProduct.price)})`,
                  onClick: () => {
                    cart.setPrice(padLine.productId, null);
                    setPad(null);
                  },
                }
              : undefined
          }
          onConfirm={(price) => {
            cart.setPrice(padLine.productId, padProduct && price === padProduct.price ? null : price);
            setPad(null);
          }}
          onClose={() => setPad(null)}
        />
      )}

      {saleView && (
        <SaleOverlay
          view={saleView}
          onNewSale={() => setSale(null)}
          onBackToCart={() => {
            setSale(null);
            setCartOpen(true);
          }}
        />
      )}
    </div>
  );
}
