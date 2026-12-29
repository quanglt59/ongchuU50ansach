"use client";

import { useCallback, useEffect, useState } from "react";
import { lineKey, roundQty } from "@/lib/pos/qty";
import type { CartLine, CartState } from "@/lib/pos/types";

// Giỏ được giữ trong localStorage để không mất khi mạng yếu hoặc lỡ tải lại trang.
const KEY = "pos-cart-v1";
const EMPTY: CartState = { lines: [], customer: "", phone: "", paid: false, debt: false };

function isLine(x: unknown): x is CartLine {
  if (!x || typeof x !== "object") return false;
  const l = x as Record<string, unknown>;
  return (
    typeof l.productId === "string" &&
    typeof l.name === "string" &&
    typeof l.unit === "string" &&
    typeof l.qty === "number" &&
    l.qty > 0 &&
    (l.price === null || typeof l.price === "number")
  );
}

function read(): CartState {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!raw || !Array.isArray(raw.lines)) return EMPTY;
    const debt = raw.debt === true;
    return {
      lines: raw.lines.filter(isLine),
      customer: typeof raw.customer === "string" ? raw.customer : "",
      phone: typeof raw.phone === "string" ? raw.phone : "",
      debt,
      paid: raw.paid === true && !debt,
    };
  } catch {
    return EMPTY;
  }
}

const sameLine = (l: CartLine, key: string) => lineKey(l.productId, l.unit) === key;

/**
 * Mỗi dòng giỏ được nhận diện bằng lineKey (mã hàng + đơn vị của dòng) vì một hàng đóng thùng
 * có thể có hai dòng: thùng và chai lẻ.
 */
export function usePosCart() {
  const [state, setState] = useState<CartState>(read);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      // Bộ nhớ đầy hoặc bị chặn: giỏ vẫn dùng được, chỉ không giữ lại khi tải lại trang.
    }
  }, [state]);

  const add = useCallback((productId: string, name: string, unit: string, qty: number) => {
    const key = lineKey(productId, unit);
    setState((s) => {
      if (s.lines.some((l) => sameLine(l, key))) {
        return { ...s, lines: s.lines.map((l) => (sameLine(l, key) ? { ...l, qty: roundQty(l.qty + qty) } : l)) };
      }
      const line: CartLine = { productId, name, unit, qty: roundQty(qty), price: null };
      return { ...s, lines: [...s.lines, line] };
    });
  }, []);

  const setQty = useCallback((key: string, qty: number) => {
    setState((s) => ({ ...s, lines: s.lines.map((l) => (sameLine(l, key) ? { ...l, qty: roundQty(qty) } : l)) }));
  }, []);

  const setPrice = useCallback((key: string, price: number | null) => {
    setState((s) => ({ ...s, lines: s.lines.map((l) => (sameLine(l, key) ? { ...l, price } : l)) }));
  }, []);

  const remove = useCallback((key: string) => {
    setState((s) => ({ ...s, lines: s.lines.filter((l) => !sameLine(l, key)) }));
  }, []);

  const setCustomer = useCallback((customer: string) => setState((s) => ({ ...s, customer })), []);
  const setPhone = useCallback((phone: string) => setState((s) => ({ ...s, phone })), []);
  // "Đã thanh toán ngay" và "Ghi nợ" loại trừ nhau: bật cái này thì tắt cái kia.
  const setPaid = useCallback((paid: boolean) => setState((s) => ({ ...s, paid, debt: paid ? false : s.debt })), []);
  const setDebt = useCallback((debt: boolean) => setState((s) => ({ ...s, debt, paid: debt ? false : s.paid })), []);
  const clear = useCallback(() => setState(EMPTY), []);
  // Thay toàn bộ giỏ (dùng khi "hủy và nhập lại" một hóa đơn).
  const load = useCallback((next: CartState) => setState(next), []);

  return { ...state, add, setQty, setPrice, remove, setCustomer, setPhone, setPaid, setDebt, clear, load };
}
