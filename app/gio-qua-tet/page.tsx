import type { Metadata } from "next";
import TetSection from "@/components/tet/TetSection";
import { loadTetBaskets } from "@/lib/tet";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Giỏ quà Tết | Ông Chú U50 Ăn Sạch",
  description: "Giỏ quà Tết đặc sản Tây Bắc: thịt gác bếp, măng khô, mật ong rừng, rượu men lá.",
};

export default async function TetPage() {
  const { baskets, isSample } = await loadTetBaskets();
  return <TetSection baskets={baskets} isSample={isSample} />;
}
