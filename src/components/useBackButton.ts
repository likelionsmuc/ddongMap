"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 휴대폰(안드로이드) 뒤로가기로 앱이 꺼지지 않고 열린 화면부터 닫히게 한다.
 *
 * 열린 화면(시트·상세·지도 외 탭)이 있는 동안 같은 URL 의 히스토리 항목을 딱 하나 더 쌓아 둔다.
 * 뒤로가기가 그 항목을 꺼내면 onBack 으로 맨 위 화면을 닫고, 아직 열린 게 남았으면 다시 쌓는다.
 * 화면 안의 닫기 버튼으로 다 닫히면 쌓아 둔 항목을 직접 걷어 낸다.
 * 항목이 여러 개면 화면을 UI 로 닫을 때 어느 항목을 지울지 꼬이기 쉬워서 하나만 쓴다.
 *
 * @param onBack 지금 맨 위 화면을 닫는 함수. 닫을 게 없으면 null
 */
export function useBackButton(onBack: (() => void) | null) {
  const onBackRef = useRef(onBack);
  const guarded = useRef(false);
  const skipNextPop = useRef(false);
  const [pops, setPops] = useState(0);
  const open = onBack !== null;

  useEffect(() => {
    onBackRef.current = onBack;
  });

  useEffect(() => {
    const onPop = () => {
      if (skipNextPop.current) {
        skipNextPop.current = false;
        return;
      }
      if (!guarded.current) return;
      guarded.current = false;
      onBackRef.current?.();
      setPops((n) => n + 1);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (open && !guarded.current) {
      // Next.js 가 pushState 를 감싸서 라우터 상태를 같이 저장하므로 돌아와도 새로고침되지 않는다
      window.history.pushState(null, "");
      guarded.current = true;
    } else if (!open && guarded.current) {
      guarded.current = false;
      skipNextPop.current = true;
      window.history.back();
    }
  }, [open, pops]);
}
