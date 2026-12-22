import type { Metadata, Viewport } from "next";
import { PosAuthProvider } from "@/lib/pos/auth";

export const metadata: Metadata = {
  title: "Bán hàng | Ông Chú U50 Ăn Sạch",
  description: "Trang bán hàng tại cửa hàng, dùng trên điện thoại.",
  manifest: "/banhang.webmanifest",
  // Trang nội bộ: không cho công cụ tìm kiếm lập chỉ mục.
  robots: { index: false, follow: false },
  icons: { apple: "/logo.png" },
  appleWebApp: { capable: true, title: "Bán hàng", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  // Cho nội dung tràn xuống dưới tai thỏ / thanh Home, rồi chừa lại bằng env(safe-area-inset-*).
  viewportFit: "cover",
  themeColor: "#143b28",
};

export default function PosLayout({ children }: { children: React.ReactNode }) {
  return <PosAuthProvider>{children}</PosAuthProvider>;
}
