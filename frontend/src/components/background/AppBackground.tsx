'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { isBettingRoute } from '@/lib/modes';

const Antigravity = dynamic(() => import('@/components/reactbits/Antigravity'), { ssr: false });

const COLORS = ['#f97316', '#ffffff', '#f97316'];

export function AppBackground() {
  const pathname = usePathname();
  const [enabled, setEnabled] = useState(false);
  const [light, setLight] = useState(false);

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const probe = document.createElement('canvas');
    const hasWebGL2 = Boolean(probe.getContext('webgl2'));

    const sync = () => {
      setEnabled(hasWebGL2 && !reducedMotion.matches && document.visibilityState === 'visible');
      setLight(document.documentElement.dataset.theme === 'light');
    };

    sync();
    reducedMotion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    return () => {
      reducedMotion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      observer.disconnect();
    };
  }, []);

  // Bet tracking uses solid colours; the animated background belongs to the laboratory.
  if (!enabled || isBettingRoute(pathname)) return null;

  return (
    <div className="app-background-layer" aria-hidden="true">
      <Antigravity
        colorMode="random"
        colors={COLORS}
        clickBurst={false}
        pulseSpeed={0}
        interactive={false}
        lightMode={light}
        opacity={light ? 0.16 : 0.4}
        maxDevicePixelRatio={1.5}
        className="h-full w-full"
      />
    </div>
  );
}

export default AppBackground;
