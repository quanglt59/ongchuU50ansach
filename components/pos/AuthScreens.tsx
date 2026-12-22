"use client";

import { useCallback, useEffect, useState } from "react";
import { FirebaseError } from "firebase/app";
import { Delete, LoaderCircle } from "lucide-react";
import { PIN_LENGTH, usePosAuth } from "@/lib/pos/auth";

const WRONG_CODES = new Set(["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email"]);
/** Sai từng này lần liên tiếp thì bắt chờ (chỉ để chặn bấm bừa, Firebase còn tự giới hạn thêm). */
const FAILS_BEFORE_WAIT = 5;
const WAIT_SECONDS = 30;

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="pos-root fixed inset-0 flex flex-col items-center justify-center overflow-y-auto bg-brand-800 px-6 pb-[max(env(safe-area-inset-bottom),24px)] pt-[max(env(safe-area-inset-top),24px)]">
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}

function Brand({ title }: { title: string }) {
  return (
    <div className="mb-8 text-center text-cream-50">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="" className="mx-auto h-20 w-20 rounded-full object-cover shadow-lg" />
      <p className="mt-4 text-sm font-semibold uppercase tracking-widest text-gold-400">Ông Chú U50 Ăn Sạch</p>
      <h1 className="mt-1 text-4xl font-extrabold">{title}</h1>
    </div>
  );
}

export function LoadingScreen() {
  return (
    <Shell>
      <div className="flex flex-col items-center text-cream-100">
        <LoaderCircle size={44} className="animate-spin" />
        <p className="mt-4 text-base font-semibold">Đang kiểm tra...</p>
      </div>
    </Shell>
  );
}

/** Màn hình khóa kiểu iPhone: nhập mã 6 số, đủ số là tự kiểm tra. */
export function PinScreen() {
  const { unlock } = usePosAuth();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [fails, setFails] = useState(0);
  const [wait, setWait] = useState(0);
  const disabled = busy || wait > 0;

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const submit = useCallback(
    async (code: string) => {
      setBusy(true);
      setError(null);
      try {
        await unlock(code); // Thành công: màn hình này được thay bằng trang bán hàng.
      } catch (err) {
        const errCode = (err as { code?: string } | null)?.code ?? "";
        setPin("");
        setShake(true);
        setTimeout(() => setShake(false), 500);
        if (WRONG_CODES.has(errCode)) {
          const next = fails + 1;
          setFails(next);
          setError("Mã không đúng");
          if (next % FAILS_BEFORE_WAIT === 0) setWait(WAIT_SECONDS);
        } else if (errCode === "auth/too-many-requests") {
          setError("Thử sai quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.");
        } else if (errCode === "auth/network-request-failed") {
          setError("Lỗi mạng. Kiểm tra lại kết nối internet.");
        } else {
          console.error("Mở khóa bán hàng thất bại:", err instanceof FirebaseError ? err.code : err);
          setError("Không mở khóa được. Vui lòng thử lại.");
        }
      } finally {
        setBusy(false);
      }
    },
    [unlock, fails]
  );

  const press = useCallback(
    (digit: string) => {
      if (disabled || pin.length >= PIN_LENGTH) return;
      const next = pin + digit;
      setPin(next);
      setError(null);
      if (next.length === PIN_LENGTH) void submit(next);
    },
    [disabled, pin, submit]
  );

  const back = useCallback(() => {
    if (disabled) return;
    setPin((p) => p.slice(0, -1));
  }, [disabled]);

  // Bàn phím máy tính (khi thử trên máy tính).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, back]);

  const keyClass =
    "flex h-[76px] w-[76px] items-center justify-center rounded-full bg-brand-700/70 text-[32px] font-semibold text-cream-50 transition active:bg-brand-500 disabled:opacity-40 [@media(max-height:720px)]:h-16 [@media(max-height:720px)]:w-16 [@media(max-height:720px)]:text-3xl";

  return (
    <Shell>
      <div className="flex flex-col items-center text-cream-50">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" className="h-16 w-16 rounded-full object-cover shadow-lg" />
        <p className="mt-3 text-xs font-semibold uppercase tracking-widest text-gold-400">Ông Chú U50 Ăn Sạch</p>
        <h1 className="mt-2 text-2xl font-bold">Nhập mã để bán hàng</h1>

        <div className={`mt-6 flex gap-4 ${shake ? "pos-shake" : ""}`} role="status" aria-label={`Đã nhập ${pin.length} trên ${PIN_LENGTH} số`}>
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
            <span
              key={i}
              className={`h-4 w-4 rounded-full border-2 border-cream-50 transition-colors ${i < pin.length ? "bg-cream-50" : "bg-transparent"}`}
            />
          ))}
        </div>

        <p className="mt-4 min-h-6 text-center text-sm font-semibold text-gold-400" aria-live="polite">
          {busy ? "Đang kiểm tra..." : wait > 0 ? `Sai nhiều lần. Thử lại sau ${wait} giây` : error}
        </p>

        <div className="mt-4 grid grid-cols-3 place-items-center gap-x-6 gap-y-4 [@media(max-height:720px)]:gap-y-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button key={d} onClick={() => press(d)} disabled={disabled} className={keyClass}>
              {d}
            </button>
          ))}
          <span />
          <button onClick={() => press("0")} disabled={disabled} className={keyClass}>
            0
          </button>
          {pin.length > 0 ? (
            <button
              onClick={back}
              disabled={disabled}
              aria-label="Xóa số cuối"
              className="flex h-[76px] w-[76px] items-center justify-center rounded-full text-cream-100 active:bg-brand-700/70 [@media(max-height:720px)]:h-16 [@media(max-height:720px)]:w-16"
            >
              <Delete size={28} />
            </button>
          ) : (
            <span />
          )}
        </div>
      </div>
    </Shell>
  );
}

export function NoAccessScreen({ uid, email }: { uid: string; email: string | null }) {
  const { lock } = usePosAuth();
  return (
    <Shell>
      <Brand title="Chưa có quyền" />
      <div className="rounded-3xl bg-cream-50 p-5 shadow-xl">
        <p className="text-base text-brand-800">
          Tài khoản <b>{email ?? "này"}</b> chưa được cấp quyền bán hàng. Hãy gửi mã dưới đây cho chủ cửa hàng để được thêm vào danh sách.
        </p>
        <p className="mt-3 select-text break-all rounded-xl bg-white p-3 font-mono text-sm text-brand-700 ring-1 ring-brand-100">
          {uid}
        </p>
        <button
          onClick={() => lock()}
          className="mt-4 h-14 w-full rounded-2xl bg-brand-700 text-lg font-extrabold text-cream-50 active:bg-brand-800"
        >
          Khóa lại và nhập mã
        </button>
      </div>
    </Shell>
  );
}

export function ErrorScreen({ message }: { message: string }) {
  return (
    <Shell>
      <Brand title="Có lỗi" />
      <div className="rounded-3xl bg-cream-50 p-5 shadow-xl">
        <p className="text-base font-semibold text-red-700">{message}</p>
        <button
          onClick={() => window.location.reload()}
          className="mt-4 h-14 w-full rounded-2xl bg-brand-700 text-lg font-extrabold text-cream-50 active:bg-brand-800"
        >
          Thử lại
        </button>
      </div>
    </Shell>
  );
}
