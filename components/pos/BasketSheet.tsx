"use client";

import { useState } from "react";
import { Gift, Plus, Search, Trash2 } from "lucide-react";
import PadSheet, { type UnitTab } from "./PadSheet";
import Sheet from "./Sheet";
import { formatVND } from "@/lib/format";
import { defaultPrice, formatNum, formatQty, lineAmount, normalizeText, presetsFor, presetsForLine, roundQty, subUnitLabel } from "@/lib/pos/qty";
import type { BasketItem, BasketTemplate, PosProduct } from "@/lib/pos/types";

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** Các tab đơn vị cho hàng đóng thùng (thùng và chai lẻ); hàng khác không cần tab. */
function tabsFor(p: PosProduct): UnitTab[] | undefined {
  if (!p.subUnit) return undefined;
  const hint = `1 ${p.unit} = ${formatNum(p.per)} ${p.subUnit}`;
  return [
    { unit: p.unit, label: cap(p.unit), presets: presetsForLine(p, p.unit), unitPrice: p.price, hint },
    { unit: p.subUnit, label: subUnitLabel(p.subUnit), presets: presetsForLine(p, p.subUnit), unitPrice: p.subPrice ?? 0, hint },
  ];
}

type Draft = { id: string | null; name: string; items: BasketItem[] };

type Picking = { kind: "add"; productId: string } | { kind: "qty"; index: number };

// Tạo hoặc sửa mẫu giỏ quà: tên giỏ và các món bên trong (số lượng theo từng món).
export default function BasketSheet({
  products,
  basket,
  onSave,
  onDelete,
  onClose,
}: {
  products: PosProduct[];
  basket: BasketTemplate | null;
  onSave: (b: { id: string | null; name: string; items: BasketItem[] }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Draft>({
    id: basket?.id ?? null,
    name: basket?.name ?? "",
    items: basket?.items.map((i) => ({ ...i })) ?? [],
  });
  const [picker, setPicker] = useState(false);
  const [query, setQuery] = useState("");
  const [picking, setPicking] = useState<Picking | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const byId = new Map(products.map((p) => [p.id, p]));
  const q = normalizeText(query);
  const list = [...products]
    .sort((a, b) => a.name.localeCompare(b.name, "vi"))
    .filter((p) => !q || normalizeText(p.name).includes(q));

  const total = draft.items.reduce((sum, it) => {
    const p = byId.get(it.productId);
    return sum + (p ? lineAmount(it.qty, defaultPrice(p, it.unit)) : 0);
  }, 0);

  const canSave = draft.name.trim().length >= 2 && draft.items.length > 0 && !busy;

  function addItem(p: PosProduct, unit: string, qty: number) {
    setDraft((d) => {
      const i = d.items.findIndex((x) => x.productId === p.id && x.unit === unit);
      if (i >= 0) {
        return { ...d, items: d.items.map((x, n) => (n === i ? { ...x, qty: roundQty(x.qty + qty) } : x)) };
      }
      return { ...d, items: [...d.items, { productId: p.id, name: p.name, unit, qty: roundQty(qty) }] };
    });
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await onSave({ id: draft.id, name: draft.name.trim(), items: draft.items });
      onClose();
    } catch (err) {
      console.error("Không lưu được giỏ quà:", err);
      const denied = (err as { code?: string })?.code === "permission-denied";
      setError(denied ? "Chưa có quyền lưu giỏ quà. Cần publish bản rules mới." : "Không lưu được. Kiểm tra mạng rồi thử lại.");
      setBusy(false);
    }
  }

  async function remove() {
    if (!draft.id) return;
    setBusy(true);
    try {
      await onDelete(draft.id);
      onClose();
    } catch (err) {
      console.error("Không xóa được giỏ quà:", err);
      setError("Không xóa được. Kiểm tra mạng rồi thử lại.");
      setBusy(false);
    }
  }

  const addProduct = picking?.kind === "add" ? byId.get(picking.productId) : undefined;
  const editItem = picking?.kind === "qty" ? draft.items[picking.index] : undefined;
  const editProduct = editItem ? byId.get(editItem.productId) : undefined;

  return (
    <>
    <Sheet onClose={onClose} className="h-[94dvh]">
      <div className="shrink-0 px-4 pb-2">
        <h2 className="flex items-center gap-2 text-2xl font-extrabold text-brand-800">
          <Gift size={26} className="text-gold-500" />
          {draft.id ? "Sửa giỏ quà" : "Tạo giỏ quà mới"}
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-3">
        <label className="block text-sm font-bold text-brand-700" htmlFor="basket-name">
          Tên giỏ quà
        </label>
        <input
          id="basket-name"
          value={draft.name}
          onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
          maxLength={80}
          placeholder="Ví dụ: Giỏ quà Tết Đồng Xanh"
          autoComplete="off"
          className="mt-1 h-12 w-full rounded-xl border border-brand-200 bg-white px-3 text-base outline-none focus:border-brand-500"
        />

        <div className="mt-4 flex items-center justify-between">
          <p className="text-sm font-bold text-brand-700">Các món bên trong ({draft.items.length})</p>
          <button
            onClick={() => setPicker(true)}
            className="flex h-10 items-center gap-1.5 rounded-full bg-brand-700 px-4 text-sm font-extrabold text-cream-50 active:bg-brand-800"
          >
            <Plus size={18} />
            Thêm món
          </button>
        </div>

        {draft.items.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-white p-4 text-center text-sm text-brand-500 ring-1 ring-brand-100">
            Chưa có món nào. Bấm «Thêm món» để chọn từ danh sách hàng.
          </p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {draft.items.map((it, i) => {
              const p = byId.get(it.productId);
              return (
                <li key={`${it.productId}|${it.unit}`} className="flex items-center gap-2 rounded-2xl bg-white p-2.5 ring-1 ring-brand-100">
                  <button onClick={() => setPicking({ kind: "qty", index: i })} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-base font-bold text-brand-800">{p?.name ?? it.name}</span>
                    <span className="block text-sm text-brand-500">
                      {p ? `${formatQty(it.qty, it.unit)} · ${formatVND(lineAmount(it.qty, defaultPrice(p, it.unit)))}` : "Không còn trong danh sách hàng"}
                    </span>
                  </button>
                  <button
                    aria-label="Xóa món"
                    onClick={() => setDraft((d) => ({ ...d, items: d.items.filter((_, n) => n !== i) }))}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-red-600 active:bg-red-50"
                  >
                    <Trash2 size={20} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {draft.items.length > 0 && (
          <p className="mt-3 flex items-baseline justify-between px-1 text-sm text-brand-600">
            <span>Giá lẻ cộng lại (khi bán vẫn sửa được)</span>
            <b className="text-lg tabular-nums text-brand-800">{formatVND(total)}</b>
          </p>
        )}

        {error && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}

        {draft.id && (
          <button
            onClick={() => (confirmDelete ? remove() : (setConfirmDelete(true), setTimeout(() => setConfirmDelete(false), 3000)))}
            disabled={busy}
            className={`mt-5 h-12 w-full rounded-2xl text-base font-bold ${
              confirmDelete ? "bg-red-600 text-white" : "border-2 border-red-200 bg-white text-red-600"
            }`}
          >
            {confirmDelete ? "Chạm lần nữa để xóa giỏ quà này" : "Xóa giỏ quà này"}
          </button>
        )}
      </div>

      <div className="shrink-0 border-t border-brand-100 px-4 pt-3">
        <button
          onClick={save}
          disabled={!canSave}
          className="h-16 w-full rounded-2xl bg-brand-700 text-xl font-extrabold text-cream-50 shadow-md transition active:scale-[0.99] active:bg-brand-800 disabled:bg-brand-200 disabled:text-brand-400 disabled:shadow-none"
        >
          {busy ? "Đang lưu..." : "Lưu giỏ quà"}
        </button>
      </div>
    </Sheet>

      {picker && (
        <Sheet onClose={() => setPicker(false)} className="h-[94dvh]">
          <div className="shrink-0 px-4 pb-2">
            <h2 className="text-2xl font-extrabold text-brand-800">Chọn món</h2>
            <div className="relative mt-2">
              <Search size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm mặt hàng..."
                autoComplete="off"
                className="h-12 w-full rounded-2xl bg-white pl-11 pr-4 text-base outline-none ring-1 ring-brand-100 focus:ring-brand-400"
              />
            </div>
          </div>
          <ul className="flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
            {list.map((p) => (
              <li key={p.id}>
                <button
                  onClick={() => setPicking({ kind: "add", productId: p.id })}
                  className="flex w-full items-center justify-between gap-3 border-b border-brand-100 px-2 py-3 text-left active:bg-brand-50"
                >
                  <span className="min-w-0 truncate text-base font-bold text-brand-800">{p.name}</span>
                  <span className="shrink-0 text-sm tabular-nums text-brand-500">
                    {formatVND(p.price)}/{p.unit}
                  </span>
                </button>
              </li>
            ))}
            {list.length === 0 && <p className="py-8 text-center text-brand-500">Không tìm thấy mặt hàng nào.</p>}
          </ul>
        </Sheet>
      )}

      {picking?.kind === "add" && addProduct && (
        <PadSheet
          key={`badd-${addProduct.id}`}
          title={addProduct.name}
          subtitle={`${formatVND(addProduct.price)}/${addProduct.unit}`}
          mode="qty"
          unit={addProduct.unit}
          unitPrice={addProduct.price}
          presets={presetsForLine(addProduct, addProduct.unit)}
          unitTabs={tabsFor(addProduct)}
          confirmLabel="Thêm vào giỏ quà"
          onConfirm={(qty, unit) => {
            addItem(addProduct, unit, qty);
            setPicking(null);
            setPicker(false);
          }}
          onClose={() => setPicking(null)}
        />
      )}

      {picking?.kind === "qty" && editItem && (
        <PadSheet
          key={`bqty-${picking.index}`}
          title={editProduct?.name ?? editItem.name}
          subtitle="Sửa số lượng trong giỏ quà"
          mode="qty"
          unit={editItem.unit}
          unitPrice={editProduct ? defaultPrice(editProduct, editItem.unit) : undefined}
          presets={editProduct ? presetsForLine(editProduct, editItem.unit) : presetsFor(editItem.unit)}
          initial={editItem.qty}
          confirmLabel="Cập nhật"
          onConfirm={(qty) => {
            setDraft((d) => ({ ...d, items: d.items.map((x, n) => (n === picking.index ? { ...x, qty: roundQty(qty) } : x)) }));
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      )}
    </>
  );
}
