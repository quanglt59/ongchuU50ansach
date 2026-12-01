import Link from "next/link";
import { Gift, Phone } from "lucide-react";
import Blossoms from "./Blossoms";
import TetDecor from "./TetDecor";
import TetTrees from "./TetTrees";
import TetCard from "./TetCard";
import { daysUntilTet, TET_NAME } from "@/lib/tet";
import type { Product } from "@/lib/types";

interface Props {
  baskets: Product[];
  isSample: boolean;
  /** true trên trang chủ: chỉ hiện vài giỏ và nút "Xem tất cả". */
  preview?: boolean;
}

export default function TetSection({ baskets, isSample, preview = false }: Props) {
  const days = daysUntilTet();
  const shown = preview ? baskets.slice(0, 4) : baskets;
  const Heading = preview ? "h2" : "h1";

  return (
    <section className="tet-bg relative overflow-hidden border-b-4 border-gold-400 text-cream-50">
      <TetTrees />
      <TetDecor />
      <Blossoms />
      <div className="relative mx-auto max-w-6xl px-4 pb-10 pt-32 text-center sm:px-6 sm:pb-32 xl:pb-24 sm:pt-32 lg:pt-14">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-gold-400">
          🧧 Chào {TET_NAME} 🧧
        </p>
        <Heading className="tet-title mt-3 text-4xl font-extrabold uppercase leading-tight sm:text-6xl">
          Giỏ quà Tết
        </Heading>
        <p className="mx-auto mt-3 max-w-2xl text-cream-100 sm:text-lg">
          Gói trọn hương vị núi rừng Tây Bắc — biếu ông bà, cha mẹ, đối tác một cái Tết sạch, ấm và
          đủ đầy.
        </p>

        {days > 0 && (
          <p className="mt-5 inline-block text-balance rounded-2xl border border-gold-400 bg-tet-900/60 px-4 py-2 text-sm font-semibold sm:rounded-full sm:px-5 sm:text-base">
            Còn <span className="text-2xl font-extrabold text-gold-400">{days}</span> ngày nữa đến Tết
            <span className="block sm:inline"> — đặt sớm để giao kịp!</span>
          </p>
        )}

        {shown.length === 0 ? (
          <p className="mt-8 text-cream-100">
            Danh sách giỏ quà đang được cập nhật. Vui lòng gọi 0565.88.5555 để được tư vấn.
          </p>
        ) : (
          <div
            className={`mt-8 grid grid-cols-2 gap-3 sm:gap-4 ${preview ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}
          >
            {shown.map((p) => (
              <TetCard key={p.id} product={p} isSample={isSample} />
            ))}
          </div>
        )}

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {preview && (
            <Link
              href="/gio-qua-tet"
              className="flex items-center gap-2 rounded-full bg-gold-400 px-7 py-3 font-extrabold text-tet-900 shadow-lg hover:bg-gold-500"
            >
              <Gift size={18} />
              Xem tất cả giỏ quà Tết
            </Link>
          )}
          <a
            href="tel:0565885555"
            className="flex items-center gap-2 rounded-full border border-cream-50/60 px-5 py-3 text-sm font-semibold sm:px-7 sm:text-base hover:bg-cream-50/10"
          >
            <Phone size={18} />
            <span>
              Đặt giỏ theo yêu cầu: <span className="whitespace-nowrap">0565.88.5555</span>
            </span>
          </a>
        </div>
      </div>
    </section>
  );
}
