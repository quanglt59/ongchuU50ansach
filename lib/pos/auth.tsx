"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "../firebase";
import { isPosDemo } from "./backend";

export type PosAuthState =
  | { status: "loading" }
  | { status: "signed-out" }
  /** Đã đăng nhập nhưng uid chưa có trong danh sách pos_staff. */
  | { status: "no-access"; uid: string; email: string | null }
  | { status: "error"; message: string }
  | { status: "ready"; uid: string; name: string };

/**
 * Mã khóa 6 số chính là MẬT KHẨU của một tài khoản Firebase dùng chung (email cố định bên dưới).
 * Mã không nằm trong code: Firebase kiểm tra ở máy chủ, và Firestore rules kiểm tra tiếp
 * uid có trong pos_staff hay không. Email chỉ là tên tài khoản, không phải bí mật.
 * Dùng đuôi .invalid để không ai nhận được thư đặt lại mật khẩu gửi tới địa chỉ này.
 */
export const POS_EMAIL = process.env.NEXT_PUBLIC_POS_EMAIL?.trim() || "banhang@ongchu.invalid";
export const PIN_LENGTH = 6;
/** Tự khóa nếu rời trang (khóa màn hình, chuyển app) quá lâu. */
const AUTO_LOCK_MS = 5 * 60 * 1000;
const now = () => Date.now();

interface PosAuthValue {
  state: PosAuthState;
  /** Mở khóa bằng mã 6 số. Ném lỗi (có thuộc tính code) nếu sai. */
  unlock: (pin: string) => Promise<void>;
  /** Khóa lại (đăng xuất). */
  lock: () => Promise<void>;
}

const PosAuthContext = createContext<PosAuthValue | null>(null);

// Chế độ demo (chỉ khi chạy dev): NEXT_PUBLIC_POS_DEMO_LOCK=1 để xem màn hình khóa, mã thử 123456.
const DEMO_LOCKED = isPosDemo && process.env.NEXT_PUBLIC_POS_DEMO_LOCK === "1";

const INITIAL: PosAuthState = isPosDemo
  ? DEMO_LOCKED
    ? { status: "signed-out" }
    : { status: "ready", uid: "demo", name: "Demo" }
  : isFirebaseConfigured
    ? { status: "loading" }
    : { status: "error", message: "Chưa cấu hình Firebase (.env.local)." };

export function PosAuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PosAuthState>(INITIAL);

  useEffect(() => {
    if (isPosDemo || !isFirebaseConfigured) return;
    let version = 0;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      const mine = ++version;
      if (!user) return setState({ status: "signed-out" });
      setState({ status: "loading" });
      try {
        // Danh sách được phép: document pos_staff/{uid}, do chủ cửa hàng tạo trong Firebase Console.
        const staff = await getDoc(doc(db, "pos_staff", user.uid));
        if (mine !== version) return;
        if (!staff.exists()) {
          // Không tự đăng xuất để không làm mất phiên admin dùng chung tài khoản này.
          return setState({ status: "no-access", uid: user.uid, email: user.email });
        }
        const staffName = typeof staff.data().name === "string" ? (staff.data().name as string).trim() : "";
        setState({
          status: "ready",
          uid: user.uid,
          name: staffName || user.displayName || user.email?.split("@")[0] || user.uid,
        });
      } catch (err) {
        console.error("Kiểm tra quyền bán hàng thất bại:", err);
        if (mine !== version) return;
        setState({ status: "error", message: "Không kiểm tra được quyền truy cập. Kiểm tra mạng rồi thử lại." });
      }
    });
    return unsubscribe;
  }, []);

  const unlock = useCallback(async (pin: string) => {
    if (isPosDemo) {
      if (pin !== "123456") throw Object.assign(new Error("demo"), { code: "auth/invalid-credential" });
      setState({ status: "ready", uid: "demo", name: "Demo" });
      return;
    }
    await signInWithEmailAndPassword(auth, POS_EMAIL, pin);
  }, []);

  const lock = useCallback(async () => {
    if (isPosDemo) return setState({ status: "signed-out" });
    await signOut(auth);
  }, []);

  // Tự khóa khi rời trang quá lâu (điện thoại tắt màn hình, chuyển sang app khác).
  const ready = state.status === "ready";
  useEffect(() => {
    if (isPosDemo || !ready) return;
    let hiddenAt = 0;
    const onChange = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = now();
      } else if (hiddenAt && now() - hiddenAt > AUTO_LOCK_MS) {
        hiddenAt = 0;
        signOut(auth).catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [ready]);

  const value = useMemo<PosAuthValue>(() => ({ state, unlock, lock }), [state, unlock, lock]);

  return <PosAuthContext.Provider value={value}>{children}</PosAuthContext.Provider>;
}

export function usePosAuth(): PosAuthValue {
  const ctx = useContext(PosAuthContext);
  if (!ctx) throw new Error("usePosAuth phải được dùng bên trong PosAuthProvider");
  return ctx;
}
