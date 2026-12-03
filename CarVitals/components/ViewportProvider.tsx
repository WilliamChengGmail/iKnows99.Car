'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type DeviceType = 'mobile' | 'tablet' | 'desktop' | 'wide';
export type OrientationType = 'portrait' | 'landscape';

export interface ViewportState {
  width: number;
  height: number;
  deviceType: DeviceType;
  orientation: OrientationType;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isTouch: boolean;
  mounted: boolean;
}

const DEFAULT_VIEWPORT: ViewportState = {
  width: 1280,
  height: 800,
  deviceType: 'desktop',
  orientation: 'landscape',
  isMobile: false,
  isTablet: false,
  isDesktop: true,
  isTouch: false,
  mounted: false,
};

const ViewportContext = createContext<ViewportState>(DEFAULT_VIEWPORT);

export function useViewport() {
  return useContext(ViewportContext);
}

function resolveDeviceType(width: number): DeviceType {
  if (width < 640) return 'mobile';
  if (width < 1024) return 'tablet';
  if (width < 1536) return 'desktop';
  return 'wide';
}

export function ViewportProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ViewportState>(DEFAULT_VIEWPORT);

  useEffect(() => {
    const computeViewport = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const deviceType = resolveDeviceType(width);
      const orientation: OrientationType = height >= width ? 'portrait' : 'landscape';

      const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
      const uaMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
        navigator.userAgent || ''
      );
      const isTouch = coarsePointer || uaMobile || navigator.maxTouchPoints > 0;

      const root = document.documentElement;
      root.dataset.device = deviceType;
      root.dataset.orientation = orientation;
      root.dataset.touch = isTouch ? 'true' : 'false';

      setState({
        width,
        height,
        deviceType,
        orientation,
        isMobile: width < 768,
        isTablet: width >= 768 && width < 1024,
        isDesktop: width >= 1024,
        isTouch,
        mounted: true,
      });
    };

    computeViewport();

    let rafId = 0;
    const handleResize = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(computeViewport);
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', computeViewport);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', computeViewport);
    };
  }, []);

  return <ViewportContext.Provider value={state}>{children}</ViewportContext.Provider>;
}
