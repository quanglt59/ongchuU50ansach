"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Phone, ShoppingCart } from "lucide-react";
import { useCart } from "@/lib/cart-context";
import { formatVND } from "@/lib/format";
import type { Product } from "@/lib/types";

const BUTTON_CLASS =
  "mt-2 flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-tet-700 px-2 py-2.5 text-xs sm:gap-2 sm:px-3 sm:text-sm font-bold text-cream-50 transition hover:bg-tet-800";

export default function TetCard({ product, isSample }: { product: Product; isSample: boolean }) {
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);
  const outOfStock = product.stock <= 0;
  const thumbnail = product.imageUrls[0];
  const href = `/san-pham/${product.id}`;

  const image = thumbnail ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={thumbnail}
      alt={product.name}
      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
    />
  ) : (
    <div className="flex h-full w-full items-center justify-center text-tet-700">Chưa có ảnh</div>
  );

  function handleAdd() {
    addItem(product);
    setAdded(true);
    setTimeout(() => setAdded(false), 1200);
  }

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-2xl border-2 border-gold-400 bg-cream-50 text-left shadow-lg transition hover:-translate-y-1 hover:shadow-2xl">
      <span className="absolute left-2 top-2 z-10 rounded-full bg-gold-400 px-2 py-0.5 text-[10px] sm:left-3 sm:top-3 sm:px-3 sm:py-1 sm:text-xs font-extrabold text-tet-900 shadow">
        {isSample ? "Mẫu tham khảo" : "Quà Tết"}
      </span>
      <Link href={href} className="block aspect-square overflow-hidden">
        {image}
      </Link>
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <h3 className="text-sm font-bold text-tet-800 sm:text-base">
          <Link href={href}>{product.name}</Link>
        </h3>
        <p className="mt-1 line-clamp-2 text-xs text-brand-700 sm:text-sm">{product.description}</p>
        <p className="mt-auto pt-2 text-lg sm:pt-3 sm:text-xl font-extrabold text-tet-700">{formatVND(product.price)}</p>
        <Link
          href={href}
          className="mt-3 flex w-full items-center justify-center whitespace-nowrap rounded-full border-2 border-tet-700 px-2 py-2 text-xs font-bold text-tet-700 transition hover:bg-tet-700 hover:text-cream-50 sm:text-sm"
        >
          Xem chi tiết
        </Link>
        {isSample ? (
          <a href="tel:0565885555" className={BUTTON_CLASS}>
            <Phone size={16} />
            Gọi tư vấn
          </a>
        ) : (
          <button
            onClick={handleAdd}
            disabled={outOfStock}
            className={`${BUTTON_CLASS} disabled:cursor-not-allowed disabled:opacity-50`}
          >
            {added ? <Check size={16} /> : <ShoppingCart size={16} />}
            {outOfStock ? "Tạm hết hàng" : added ? "Đã thêm" : "Thêm vào giỏ"}
          </button>
        )}
      </div>
    </div>
  );
}
