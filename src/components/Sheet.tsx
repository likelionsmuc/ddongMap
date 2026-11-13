"use client";

import { useEffect, type ReactNode } from "react";

/**
 * 휴대폰: 아래에서 올라오는 시트 / 넓은 화면: 오른쪽 패널.
 * 바깥(어두운 곳)을 누르거나 Esc 를 누르면 닫힌다.
 */
export function Sheet({
  label,
  onClose,
  children,
}: {
  /** 화면 읽기 프로그램용 제목 */
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50 backdrop-blur-[2px] md:flex-row"
    >
      <div className="min-h-[10%] flex-1" onClick={onClose} />
      <div className="flex h-[85%] max-h-[88%] w-full flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl md:h-full md:max-h-none md:w-[460px] md:rounded-l-3xl md:rounded-tr-none">
        {/* 휴대폰에서만 보이는 손잡이 */}
        <div
          className="flex w-full shrink-0 cursor-pointer justify-center bg-blue-600 py-2.5 md:hidden"
          onClick={onClose}
        >
          <div className="h-1.5 w-12 rounded-full bg-white/40" />
        </div>
        {children}
      </div>
    </div>
  );
}
