"use client";

import { useEffect, useMemo, useState } from "react";
import { LoaderCircle, Pencil, Plus, Search, X } from "lucide-react";
import { formatVND } from "@/lib/format";
import {
  subscribeAllProducts,
  subscribeImportPrices,
  subscribeRecentRequests,
  subscribeRequest,
  submitNewProduct,
  submitPriceUpdate,
  type PriceChanges,
  type RequestRow,
  type RequestState,
} from "@/lib/pos/adminCatalog";
import { formatNum, normalizeText } from "@/lib/pos/qty";
import { formatDateTime } from "@/lib/pos/time";
import type { PosProduct } from "@/lib/pos/types";

type CatFilter = "tat-ca" | "tuoi" | "kho";
type Modal = { mode: "edit"; product: PosProduct } | { mode: "create" } | null;

const digits = (s: string) => s.replace(/\D/g, "").slice(0, 10);
const toNum = (s: string) => (s === "" ? null : Number(s));
// Số lượng có thể lẻ (2,5 kg): giữ chữ số và một dấu thập phân.
const dec = (s: string) => {
  const t = s.replace(/[^\d.,]/g, "").replace(",", ".");
  const i = t.indexOf(".");
  return (i < 0 ? t : t.slice(0, i + 1) + t.slice(i + 1).replace(/\./g, "")).slice(0, 9);
};
const toDec = (s: string) => {
  if (s === "" || s === ".") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}${Math.random().toString(36).slice(2)}`);

function margin(price: number, cost: number | null): { text: string; loss: boolean } | null {
  if (cost === null || price <= 0) return null;
  const diff = price - cost;
  return { text: `${formatVND(diff)} (${(Math.round((diff / price) * 1000) / 10).toLocaleString("vi-VN")}%)`, loss: diff < 0 };
}

export default function PriceTable() {
  const [products, setProducts] = useState<PosProduct[] | null>(null);
  const [costs, setCosts] = useState<Map<string, number | null> | null>(null);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<CatFilter>("tat-ca");
  const [modal, setModal] = useState<Modal>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const onErr = (err: unknown) => {
      console.error("Không đọc được bảng giá:", err);
      const denied = (err as { code?: string })?.code === "permission-denied";
      setError(denied ? "Chưa có quyền đọc bảng giá. Cần publish bản rules mới." : "Không tải được dữ liệu. Kiểm tra mạng.");
    };
    const offs = [
      subscribeAllProducts(setProducts, onErr),
      // Giá nhập chỉ là phần thêm: lỗi ở đây thì vẫn hiện giá bán.
      subscribeImportPrices(setCosts, (e) => console.error("Không đọc được giá nhập:", e)),
      subscribeRecentRequests(setRequests, (e) => console.error("Không đọc được lịch sử:", e)),
    ];
    return () => offs.forEach((f) => f());
  }, []);

  const list = useMemo(() => {
    const q = normalizeText(query);
    return (products ?? []).filter((p) => (cat === "tat-ca" || p.category === cat) && (!q || normalizeText(p.name).includes(q)));
  }, [products, cat, query]);

  function flash(text: string) {
    setToast(text);
    setTimeout(() => setToast(null), 4000);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["tat-ca", "Tất cả"],
              ["tuoi", "Đồ tươi"],
              ["kho", "Đồ khô"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setCat(key)}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${
                cat === key ? "border-brand-700 bg-brand-700 text-cream-50" : "border-brand-200 bg-cream-50 text-brand-700 hover:border-brand-400"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-brand-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mặt hàng"
              className="h-9 w-44 rounded-full border border-brand-200 bg-cream-50 pl-9 pr-3 text-sm outline-none focus:border-brand-500"
            />
          </div>
          <button
            onClick={() => setModal({ mode: "create" })}
            className="flex h-9 items-center gap-1.5 rounded-full bg-brand-700 px-4 text-sm font-semibold text-cream-50 hover:bg-brand-800"
          >
            <Plus size={16} />
            Thêm sản phẩm
          </button>
        </div>
      </div>

      {toast && <p className="rounded-xl bg-brand-100 px-4 py-3 text-sm font-semibold text-brand-800">{toast}</p>}
      {error && <p className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</p>}
      {costs === null && products !== null && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          Chưa đọc được giá nhập (cần publish rules mới và bot ghi <b>pos_import_prices</b>). Giá bán vẫn hiện và sửa được.
        </p>
      )}

      {products === null && !error ? (
        <p className="py-8 text-center text-brand-500">Đang tải...</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-brand-100">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <thead className="bg-brand-50 text-brand-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Mặt hàng</th>
                <th className="px-4 py-2.5 text-right font-semibold">Tồn kho</th>
                <th className="px-4 py-2.5 text-right font-semibold">Giá nhập</th>
                <th className="px-4 py-2.5 text-right font-semibold">Giá bán</th>
                <th className="px-4 py-2.5 text-right font-semibold">Lãi mỗi đơn vị</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {list.map((p) => {
                const cost = costs?.get(p.id) ?? null;
                const m = margin(p.price, cost);
                const subCost = cost !== null && p.subUnit && p.per > 0 ? Math.round(cost / p.per) : null;
                const subM = p.subUnit && p.subPrice !== null ? margin(p.subPrice, subCost) : null;
                return (
                  <tr key={p.id} className="border-t border-brand-100 bg-white">
                    <td className="px-4 py-2.5">
                      <span className="font-bold text-brand-800">{p.name}</span>
                      <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-600">{p.category === "tuoi" ? "Đồ tươi" : "Đồ khô"}</span>
                      {p.stock <= 0 && <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Hết hàng, không hiện ở /banhang</span>}
                      <span className="block text-xs text-brand-500">mỗi {p.unit}</span>
                    </td>
                    <td className={`px-4 py-2.5 text-right tabular-nums ${p.stock <= 0 ? "font-bold text-amber-700" : "text-brand-700"}`}>
                      {p.stock <= 0 ? "Hết" : `${formatNum(p.stock)} ${p.unit}`}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-brand-700">
                      {cost === null ? "—" : formatVND(cost)}
                      {p.subUnit && <span className="block text-xs text-brand-500">{subCost === null ? "—" : `≈ ${formatVND(subCost)}`}/{p.subUnit}</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-brand-800">
                      {formatVND(p.price)}
                      {p.subUnit && p.subPrice !== null && (
                        <span className="block text-xs font-normal text-brand-500">
                          {formatVND(p.subPrice)}/{p.subUnit}
                        </span>
                      )}
                    </td>
                    <td className={`px-4 py-2.5 text-right tabular-nums ${m?.loss ? "font-bold text-red-600" : "text-brand-700"}`}>
                      {m ? m.text : "—"}
                      {m?.loss && <span className="block text-xs">Đang bán dưới giá nhập</span>}
                      {subM && <span className={`block text-xs ${subM.loss ? "font-bold text-red-600" : "text-brand-500"}`}>{p.subUnit}: {subM.text}</span>}
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <button
                        aria-label={`Sửa giá ${p.name}`}
                        onClick={() => setModal({ mode: "edit", product: p })}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-brand-700 hover:bg-brand-100"
                      >
                        <Pencil size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {list.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-brand-500">
                    Không có mặt hàng nào.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-brand-500">
        Sửa giá bán áp dụng cho các đơn bán từ bây giờ, hóa đơn cũ không đổi. Sửa giá nhập là đổi giá nhập mặc định cho các lần nhập hàng sau; các lô đã nhập và lợi nhuận đã tính giữ nguyên.
      </p>

      {requests.length > 0 && (
        <div className="rounded-xl border border-brand-100 bg-cream-50 p-4">
          <p className="mb-2 text-sm font-semibold text-brand-700">Thay đổi gần đây</p>
          <ul className="divide-y divide-brand-100 text-sm">
            {requests.map((r) => {
              const product = r.productId ? products?.find((p) => p.id === r.productId) : null;
              const what = [
                r.price !== null ? `giá bán ${formatVND(r.price)}` : "",
                r.cost !== null ? `giá nhập ${formatVND(r.cost)}` : "",
                r.subPrice !== null ? `giá bán lẻ ${formatVND(r.subPrice)}` : "",
                r.category !== null && r.type === "update" ? `nhóm ${r.category === "tuoi" ? "đồ tươi" : "đồ khô"}` : "",
                r.stockAdd !== null ? `nhập thêm ${formatNum(r.stockAdd)}` : "",
                r.stockSet !== null ? `đặt tồn ${formatNum(r.stockSet)}` : "",
              ]
                .filter(Boolean)
                .join(", ");
              return (
                <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-1.5">
                  <span className="min-w-0 text-brand-800">
                    {r.type === "create" ? "Thêm " : "Sửa "}
                    <b>{r.name ?? product?.name ?? r.productId ?? "mặt hàng"}</b>
                    {what ? `: ${what}` : ""}
                  </span>
                  <span className="shrink-0 text-xs text-brand-500">
                    {r.atMs ? formatDateTime(r.atMs) : ""} · {r.by} ·{" "}
                    <span className={r.status === "error" ? "font-bold text-red-600" : r.status === "done" ? "text-brand-600" : "text-amber-700"}>
                      {r.status === "done" ? "đã áp dụng" : r.status === "error" ? `lỗi: ${r.error ?? ""}` : "chờ bot"}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {modal && (
        <ProductModal
          key={modal.mode === "edit" ? modal.product.id : "create"}
          modal={modal}
          currentCost={modal.mode === "edit" ? (costs?.get(modal.product.id) ?? null) : null}
          onClose={() => setModal(null)}
          onDone={(text) => {
            setModal(null);
            flash(text);
          }}
        />
      )}
    </div>
  );
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-brand-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-brand-500">{hint}</span>}
    </label>
  );
}

const inputCls = "h-11 w-full rounded-lg border border-brand-200 bg-white px-3 text-base outline-none focus:border-brand-500";

function ProductModal({
  modal,
  currentCost,
  onClose,
  onDone,
}: {
  modal: NonNullable<Modal>;
  currentCost: number | null;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const editing = modal.mode === "edit" ? modal.product : null;
  const [name, setName] = useState(editing?.name ?? "");
  const [category, setCategory] = useState<"tuoi" | "kho">(editing?.category ?? "kho");
  const [stockMode, setStockMode] = useState<"none" | "add" | "set">("none");
  const [unit, setUnit] = useState("kg");
  const [price, setPrice] = useState(editing ? String(editing.price) : "");
  const [cost, setCost] = useState(currentCost !== null ? String(currentCost) : "");
  const [packed, setPacked] = useState(false);
  const [subUnit, setSubUnit] = useState("chai");
  const [per, setPer] = useState("");
  const [subPrice, setSubPrice] = useState(editing?.subPrice != null ? String(editing.subPrice) : "");
  const [stock, setStock] = useState("");
  const [busy, setBusy] = useState(false);
  const [reqId, setReqId] = useState<string | null>(null);
  const [track, setTrack] = useState<RequestState | null>(null);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Theo dõi yêu cầu đã gửi cho tới khi bot xử lý xong.
  useEffect(() => {
    if (!reqId) return;
    return subscribeRequest(reqId, setTrack, (e) => console.error("Không theo dõi được yêu cầu:", e));
  }, [reqId]);

  useEffect(() => {
    if (track?.status === "done") onDone(editing ? `Đã cập nhật giá ${editing.name}.` : `Đã thêm sản phẩm ${name.trim()}.`);
  }, [track?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const waiting = reqId !== null && track?.status !== "error";
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => setSlow(true), 30000);
    return () => clearTimeout(t);
  }, [waiting]);

  const priceN = toNum(price);
  const costN = toNum(cost);
  const subPriceN = toNum(subPrice);
  const perN = toNum(per);
  const stockN = toDec(stock);
  const unitLabel = editing ? editing.unit : unit.trim() || "đơn vị";
  const m = priceN !== null ? margin(priceN, costN) : null;

  let changes: PriceChanges = {};
  if (editing) {
    if (priceN !== null && priceN !== editing.price) changes.price = priceN;
    if (costN !== null && costN !== currentCost) changes.cost = costN;
    if (editing.subUnit && subPriceN !== null && subPriceN !== editing.subPrice) changes.subPrice = subPriceN;
    if (name.trim().length >= 2 && name.trim() !== editing.name) changes.name = name.trim();
    if (category !== editing.category) changes.category = category;
    if (stockMode === "add" && stockN !== null && stockN > 0) changes.stockAdd = stockN;
    if (stockMode === "set" && stockN !== null) changes.stockSet = stockN;
  } else {
    changes = {};
  }

  const valid = editing
    ? Object.keys(changes).length > 0
    : name.trim().length >= 2 &&
      unit.trim().length >= 1 &&
      priceN !== null &&
      costN !== null &&
      (!packed || (subUnit.trim().length >= 1 && perN !== null && perN > 0 && subPriceN !== null));

  async function submit() {
    setBusy(true);
    setError(null);
    setTrack(null);
    setSlow(false);
    const id = newId();
    try {
      if (editing) await submitPriceUpdate(id, editing.id, changes);
      else
        await submitNewProduct(id, {
          name,
          category,
          unit,
          price: priceN ?? 0,
          cost: costN ?? 0,
          ...(packed ? { subUnit, per: perN ?? 0, subPrice: subPriceN ?? 0 } : {}),
          ...(stockN !== null && stockN > 0 ? { stock: stockN } : {}),
        });
      setReqId(id);
    } catch (err) {
      console.error("Không gửi được yêu cầu:", err);
      const denied = (err as { code?: string })?.code === "permission-denied";
      setError(denied ? "Chưa có quyền gửi yêu cầu. Cần publish bản rules mới." : "Không gửi được. Kiểm tra mạng rồi thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-modal="true">
      <div className="my-auto w-full max-w-md rounded-2xl bg-cream-50 p-5 shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-brand-800">{editing ? `Sửa giá: ${editing.name}` : "Thêm sản phẩm mới"}</h2>
          <button aria-label="Đóng" onClick={onClose} disabled={waiting} className="flex h-8 w-8 items-center justify-center rounded-full text-brand-600 hover:bg-brand-100 disabled:opacity-40">
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-col gap-3">
          {!editing && (
            <>
              <Field label="Tên sản phẩm">
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className={inputCls} placeholder="Ví dụ: Măng khô Tây Bắc" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Nhóm">
                  <select value={category} onChange={(e) => setCategory(e.target.value as "tuoi" | "kho")} className={inputCls}>
                    <option value="tuoi">Đồ tươi</option>
                    <option value="kho">Đồ khô</option>
                  </select>
                </Field>
                <Field label="Đơn vị tính">
                  <input value={unit} onChange={(e) => setUnit(e.target.value)} list="unit-list" maxLength={20} className={inputCls} />
                  <datalist id="unit-list">
                    {["kg", "g", "lít", "chai", "thùng", "hộp", "gói", "chục"].map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </Field>
              </div>
            </>
          )}

          {editing && (
            <>
              <Field label="Tên sản phẩm" hint="Hóa đơn đã bán giữ nguyên tên cũ.">
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className={inputCls} />
              </Field>
              <Field label="Nhóm">
                <select value={category} onChange={(e) => setCategory(e.target.value as "tuoi" | "kho")} className={inputCls}>
                  <option value="tuoi">Đồ tươi</option>
                  <option value="kho">Đồ khô</option>
                </select>
              </Field>
            </>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label={`Giá nhập (mỗi ${unitLabel})`}>
              <input value={cost} onChange={(e) => setCost(digits(e.target.value))} inputMode="numeric" className={inputCls} placeholder="0" />
            </Field>
            <Field label={`Giá bán (mỗi ${unitLabel})`}>
              <input value={price} onChange={(e) => setPrice(digits(e.target.value))} inputMode="numeric" className={inputCls} placeholder="0" />
            </Field>
          </div>

          {m && (
            <p className={`rounded-lg px-3 py-2 text-sm ${m.loss ? "bg-red-50 font-bold text-red-700" : "bg-brand-100 text-brand-800"}`}>
              Lãi mỗi {unitLabel}: {m.text}
              {m.loss ? ". Đang bán dưới giá nhập!" : ""}
            </p>
          )}

          {editing && (
            <div className="rounded-lg border border-brand-200 bg-white p-3">
              <p className="text-sm font-semibold text-brand-700">
                Tồn kho hiện tại: <b className={editing.stock <= 0 ? "text-amber-700" : "text-brand-800"}>{editing.stock <= 0 ? "hết hàng" : `${formatNum(editing.stock)} ${editing.unit}`}</b>
              </p>
              <div className="mt-2 grid grid-cols-3 gap-1.5 text-sm font-semibold">
                {(
                  [
                    ["none", "Giữ nguyên"],
                    ["add", "Nhập thêm"],
                    ["set", "Đặt lại số tồn"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStockMode(key)}
                    className={`h-9 rounded-lg border px-1 ${stockMode === key ? "border-brand-700 bg-brand-700 text-cream-50" : "border-brand-200 text-brand-700"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {stockMode !== "none" && (
                <div className="mt-2">
                  <input
                    value={stock}
                    onChange={(e) => setStock(dec(e.target.value))}
                    inputMode="decimal"
                    className={inputCls}
                    placeholder={`Số lượng (${editing.unit})`}
                  />
                  <p className="mt-1 text-xs text-brand-500">
                    {stockMode === "add"
                      ? `Cộng thêm vào tồn, thành một lô mới theo giá nhập mặc định (${costN !== null ? formatVND(costN) : "chưa có"}).`
                      : "Kiểm kê: số tồn sẽ đúng bằng số bạn nhập (nhập 0 nếu đã hết)."}
                  </p>
                </div>
              )}
            </div>
          )}

          {editing?.subUnit && (
            <Field label={`Giá bán lẻ (mỗi ${editing.subUnit})`} hint={`1 ${editing.unit} = ${editing.per} ${editing.subUnit}`}>
              <input value={subPrice} onChange={(e) => setSubPrice(digits(e.target.value))} inputMode="numeric" className={inputCls} />
            </Field>
          )}

          {!editing && (
            <>
              <label className="flex items-center gap-2 text-sm font-semibold text-brand-700">
                <input type="checkbox" checked={packed} onChange={(e) => setPacked(e.target.checked)} className="h-4 w-4" />
                Hàng đóng thùng, bán được cả thùng lẫn lẻ từng chai
              </label>
              {packed && (
                <div className="grid grid-cols-3 gap-3">
                  <Field label="Đơn vị lẻ">
                    <input value={subUnit} onChange={(e) => setSubUnit(e.target.value)} maxLength={20} className={inputCls} />
                  </Field>
                  <Field label={`Số ${subUnit || "lẻ"}/${unit || "thùng"}`}>
                    <input value={per} onChange={(e) => setPer(digits(e.target.value).slice(0, 4))} inputMode="numeric" className={inputCls} />
                  </Field>
                  <Field label={`Giá bán/${subUnit || "lẻ"}`}>
                    <input value={subPrice} onChange={(e) => setSubPrice(digits(e.target.value))} inputMode="numeric" className={inputCls} />
                  </Field>
                </div>
              )}
              <Field label={`Số lượng nhập ban đầu (${unitLabel}, không bắt buộc)`} hint="Chỉ khi còn hàng thì sản phẩm mới hiện ở trang bán hàng. Bot ghi thành một lô với giá nhập ở trên.">
                <input value={stock} onChange={(e) => setStock(dec(e.target.value))} inputMode="decimal" className={inputCls} placeholder="0" />
              </Field>
            </>
          )}
        </div>

        {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
        {track?.status === "error" && (
          <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">Bot không áp dụng được: {track.error ?? "lỗi không rõ"}. Sửa lại rồi gửi lại.</p>
        )}
        {waiting && (
          <p className="mt-3 flex items-center gap-2 rounded-lg bg-brand-100 p-3 text-sm font-semibold text-brand-800">
            <LoaderCircle size={16} className="animate-spin" />
            {slow ? "Bot phản hồi chậm hơn bình thường, kiểm tra bot đang chạy." : "Đang gửi cho bot..."}
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-3">
          <button onClick={onClose} disabled={waiting} className="h-11 rounded-lg bg-brand-100 text-sm font-bold text-brand-800 disabled:opacity-40">
            Hủy
          </button>
          <button
            onClick={() => {
              setReqId(null);
              void submit();
            }}
            disabled={!valid || busy || waiting}
            className="h-11 rounded-lg bg-brand-700 text-sm font-bold text-cream-50 disabled:opacity-40"
          >
            {busy ? "Đang gửi..." : editing ? "Lưu giá" : "Thêm sản phẩm"}
          </button>
        </div>
      </div>
    </div>
  );
}
