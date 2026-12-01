// Chạy 1 lần để đưa các giỏ quà Tết mẫu vào Firestore, sau đó vào Admin sửa giá và thay ảnh thật.
// LƯU Ý: sau khi chạy, các giỏ này là sản phẩm thật — khách đặt mua được.
//
// Cách chạy (PowerShell):
//   $env:SEED_ADMIN_EMAIL="email admin của bạn"
//   $env:SEED_ADMIN_PASSWORD="mật khẩu admin của bạn"
//   node scripts/seed-tet.mjs

import { readFileSync } from "node:fs";
import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { addDoc, collection, getDocs, getFirestore, query, where } from "firebase/firestore";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf-8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)])
);

const { SEED_ADMIN_EMAIL: email, SEED_ADMIN_PASSWORD: password } = process.env;
if (!email || !password) {
  console.error("Thiếu SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD trong biến môi trường.");
  process.exit(1);
}

const samples = JSON.parse(readFileSync(new URL("../lib/tet-samples.json", import.meta.url), "utf-8"));

async function main() {
  const app = initializeApp({
    apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: env.NEXT_PUBLIC_FIREBASE_APP_ID,
  });
  await signInWithEmailAndPassword(getAuth(app), email, password);
  const products = collection(getFirestore(app), "products");

  // Chạy lại không tạo trùng: bỏ qua giỏ đã có cùng tên.
  const existing = await getDocs(query(products, where("category", "==", "gio-qua-tet")));
  const names = new Set(existing.docs.map((d) => d.data().name));

  for (const [index, { key, ...basket }] of samples.entries()) {
    if (names.has(basket.name)) {
      console.log(`Bỏ qua (đã có): ${basket.name}`);
      continue;
    }
    const now = Date.now() - index;
    await addDoc(products, {
      ...basket,
      category: "gio-qua-tet",
      imageUrls: [`/tet/${key}.svg`, "/tet/anh-2.svg", "/tet/anh-3.svg", "/tet/anh-4.svg"],
      stock: 50,
      isVisible: true,
      createdAt: now,
      updatedAt: now,
    });
    console.log(`Đã thêm: ${basket.name}`);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("Seed thất bại:", err);
  process.exit(1);
});
