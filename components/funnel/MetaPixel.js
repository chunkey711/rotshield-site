'use client';

import Script from 'next/script';
import { useEffect, useState } from 'react';
import { META_PIXEL_ID, PIXEL_SCRIPT_URL, clearMetaCookies, ensureFbp, installPixel } from '@/lib/funnel/meta';

// Пиксель Meta только на страницах воронки и только когда можно (#67, #65).
// Ответ Under 16 или отзыв согласия уже загруженному пикселю — consent revoke:
// fbq перестаёт отправлять что-либо. onStatus(true|false) — загрузился ли скрипт
// (false — блокировщик), уходит в лид как pixel_loaded.
export function MetaPixel({ enabled, onStatus }) {
  const [wanted, setWanted] = useState(false);

  useEffect(() => {
    if (!META_PIXEL_ID) return;
    if (enabled) {
      ensureFbp();
      installPixel();
      window.fbq('consent', 'grant');
      setWanted(true);
    } else if (window.fbq) {
      window.fbq('consent', 'revoke');
      clearMetaCookies();
    }
  }, [enabled]);

  if (!wanted) return null;
  return <Script src={PIXEL_SCRIPT_URL} onLoad={() => onStatus(true)} onError={() => onStatus(false)} />;
}
