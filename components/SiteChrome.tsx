"use client";

import { usePathname } from "next/navigation";

// Header và Footer của web bán hàng. Trang /banhang (dùng trên điện thoại ở cửa hàng) có giao diện riêng nên bỏ hai phần này.
export default function SiteChrome({
  header,
  footer,
  children,
}: {
  header: React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const standalone = pathname === "/banhang" || pathname.startsWith("/banhang/");

  return (
    <>
      {!standalone && header}
      <main className="flex-1">{children}</main>
      {!standalone && footer}
    </>
  );
}
