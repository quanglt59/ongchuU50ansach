"use client";

import { useRef, useState } from "react";
import { X } from "lucide-react";

// Bảng trượt từ dưới lên kiểu iOS: bấm nút "Đóng", chạm nền mờ hoặc kéo thanh nhỏ xuống để đóng.
export default function Sheet({
  onClose,
  children,
  className = "",
}: {
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startY = useRef(0);

  return (
    <div className="fixed inset-0 z-50 flex items-end" role="dialog" aria-modal="true">
      <div className="pos-backdrop absolute inset-0 bg-black/45" onClick={onClose} />
      <div
        className={`pos-sheet relative flex max-h-[94dvh] w-full flex-col rounded-t-[28px] bg-cream-50 pb-[max(env(safe-area-inset-bottom),12px)] shadow-2xl ${className}`}
        style={{
          transform: dy > 0 ? `translateY(${dy}px)` : undefined,
          transition: dragging ? "none" : "transform 0.2s ease-out",
        }}
      >
        <div
          className="shrink-0 touch-none py-3"
          onTouchStart={(e) => {
            startY.current = e.touches[0].clientY;
            setDragging(true);
          }}
          onTouchMove={(e) => setDy(Math.max(0, e.touches[0].clientY - startY.current))}
          onTouchEnd={() => {
            setDragging(false);
            if (dy > 110) onClose();
            else setDy(0);
          }}
        >
          <div className="mx-auto h-1.5 w-10 rounded-full bg-brand-200" />
        </div>
        <button
          onClick={onClose}
          className="absolute right-2.5 top-0 z-10 flex h-9 items-center gap-1 rounded-full bg-brand-100 pl-2.5 pr-3.5 text-[15px] font-bold text-brand-800 active:bg-brand-200"
        >
          <X size={18} />
          Đóng
        </button>
        {children}
      </div>
    </div>
  );
}
