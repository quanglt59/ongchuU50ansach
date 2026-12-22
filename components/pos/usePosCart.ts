"use client";

import { useCallback, useEffect, useState } from "react";
import { roundQty } from "@/lib/pos/qty";
import type { CartLine, CartState, PosProduct } from "@/lib/pos/types";

// Giỏ được giữ trong localStorage để không mất khi mạng yếu hoặc lỡ tải lại trang.
const KEY = "pos-cart-v1";
const EMPTY: CartState = { lines: [], customer: "", debt: false };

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
    return {
      lines: raw.lines.filter(isLine),
      customer: typeof raw.customer === "string" ? raw.customer : "",
      debt: raw.debt === true,
    };
  } catch {
    return EMPTY;
  }
}

export function usePosCart() {
  const [state, setState] = useState<CartState>(read);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      // Bộ nhớ đầy hoặc bị chặn: giỏ vẫn dùng được, chỉ không giữ lại khi tải lại trang.
    }
  }, [state]);

  const add = useCallback((product: PosProduct, qty: number) => {
    setState((s) => {
      const existing = s.lines.find((l) => l.productId === product.id);
      if (existing) {
        return {
          ...s,
          lines: s.lines.map((l) =>
            l.productId === product.id ? { ...l, qty: roundQty(l.qty + qty) } : l
          ),
        };
      }
      const line: CartLine = {
        productId: product.id,
        name: product.name,
        unit: product.unit,
        qty: roundQty(qty),
        price: null,
      };
      return { ...s, lines: [...s.lines, line] };
    });
  }, []);

  const setQty = useCallback((productId: string, qty: number) => {
    setState((s) => ({
      ...s,
      lines: s.lines.map((l) => (l.productId === productId ? { ...l, qty: roundQty(qty) } : l)),
    }));
  }, []);

  const setPrice = useCallback((productId: string, price: number | null) => {
    setState((s) => ({
      ...s,
      lines: s.lines.map((l) => (l.productId === productId ? { ...l, price } : l)),
    }));
  }, []);

  const remove = useCallback((productId: string) => {
    setState((s) => ({ ...s, lines: s.lines.filter((l) => l.productId !== productId) }));
  }, []);

  const setCustomer = useCallback((customer: string) => setState((s) => ({ ...s, customer })), []);
  const setDebt = useCallback((debt: boolean) => setState((s) => ({ ...s, debt })), []);
  const clear = useCallback(() => setState(EMPTY), []);

  return { ...state, add, setQty, setPrice, remove, setCustomer, setDebt, clear };
}
