import { useCallback, useEffect, useRef, type RefObject } from 'react';

export type ScrollDirection = -1 | 1;

// Physics tuning constants (isolated here for easy smoke-test adjustments)
const MAX_DT_SECONDS = 0.05;
const BASE_SPEED_PX_S = 460;
const MAX_SPEED_PX_S = 1750;
const HOLD_ACCEL_DELAY_MS = 140;
const HOLD_ACCEL_RAMP_MS = 660;
const ACCEL_RESPONSE = 14;
const RELEASE_DECAY_RATE = 18;
const STOP_EPSILON_PX_S = 10;
const TAP_MIN_STEP_PX = 105;
const TAP_MAX_HOLD_MS = 160;
const PAGE_STEP_RATIO = 0.88;
const PAGE_TWEEN_MS = 180;

interface PageTween {
  startTop: number;
  targetTop: number;
  startMs: number;
  durationMs: number;
}

export interface PdfScrollController {
  scrollByStep: (deltaPx: number) => void;
  startContinuousScroll: (dir: ScrollDirection) => void;
  stopContinuousScroll: (dir?: ScrollDirection) => void;
  pageBy: (dir: ScrollDirection) => void;
  scrollToTop: () => void;
  scrollToBottom: () => void;
  stopAllScrolling: () => void;
}

/**
 * Focus-independent, delta-time normalized requestAnimationFrame smooth scroll
 * controller using a floating-point virtualScrollTop accumulator to prevent
 * subpixel rounding stalls at 100% DPI in Chromium.
 */
export function usePdfScrollController(
  scrollContainerRef: RefObject<HTMLDivElement | null>,
  onScrollSync?: () => void,
): PdfScrollController {
  const onScrollSyncRef = useRef(onScrollSync);
  onScrollSyncRef.current = onScrollSync;

  const rafIdRef = useRef<number | null>(null);
  const lastFrameMsRef = useRef(0);
  const virtualScrollTopRef = useRef(0);
  const velocityRef = useRef(0);
  const heldOrderRef = useRef<ScrollDirection[]>([]);
  const pressStartMsRef = useRef(0);
  const pressMovedPxRef = useRef(0);
  const tapRemainingRef = useRef(0);
  const tweenRef = useRef<PageTween | null>(null);

  const cancelRaf = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    lastFrameMsRef.current = 0;
  }, []);

  const stopAllScrolling = useCallback(() => {
    heldOrderRef.current = [];
    velocityRef.current = 0;
    tapRemainingRef.current = 0;
    tweenRef.current = null;
    cancelRaf();
  }, [cancelRaf]);

  const step = useCallback(
    (now: number) => {
      const el = scrollContainerRef.current;
      if (!el) {
        stopAllScrolling();
        return;
      }

      if (lastFrameMsRef.current === 0) {
        lastFrameMsRef.current = now;
      }
      const dt = Math.min(
        MAX_DT_SECONDS,
        Math.max(0.001, (now - lastFrameMsRef.current) / 1000),
      );
      lastFrameMsRef.current = now;

      const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
      if (Math.abs(el.scrollTop - virtualScrollTopRef.current) > 1.5) {
        virtualScrollTopRef.current = el.scrollTop;
      }

      // Mode 1: Cancelable PageUp / PageDown cubic ease-out tween
      const tween = tweenRef.current;
      if (tween) {
        const t = Math.max(0, Math.min(1, (now - tween.startMs) / tween.durationMs));
        const eased = 1 - Math.pow(1 - t, 3);
        const nextTop = Math.max(
          0,
          Math.min(maxScrollTop, tween.startTop + (tween.targetTop - tween.startTop) * eased),
        );
        virtualScrollTopRef.current = nextTop;
        el.scrollTop = nextTop;
        if (t >= 1) {
          tweenRef.current = null;
          cancelRaf();
          return;
        }
        rafIdRef.current = requestAnimationFrame(step);
        return;
      }

      // Mode 2: Hold acceleration / quick-tap glide / exponential release decay
      const held = heldOrderRef.current;
      const activeDir = held.length > 0 ? held[held.length - 1] : null;
      let delta = 0;

      if (activeDir !== null) {
        const elapsedMs = Math.max(0, now - pressStartMsRef.current);
        const ramp = Math.max(
          0,
          Math.min(1, (elapsedMs - HOLD_ACCEL_DELAY_MS) / HOLD_ACCEL_RAMP_MS),
        );
        const targetSpeed = BASE_SPEED_PX_S + (MAX_SPEED_PX_S - BASE_SPEED_PX_S) * ramp * ramp;
        const blend = 1 - Math.exp(-ACCEL_RESPONSE * dt);
        velocityRef.current += (activeDir * targetSpeed - velocityRef.current) * blend;
        delta = velocityRef.current * dt;
        pressMovedPxRef.current += Math.abs(delta);
      } else if (Math.abs(tapRemainingRef.current) > 0.5) {
        const slice = tapRemainingRef.current * (1 - Math.exp(-RELEASE_DECAY_RATE * dt));
        tapRemainingRef.current -= slice;
        delta = slice;
      } else {
        tapRemainingRef.current = 0;
        velocityRef.current *= Math.exp(-RELEASE_DECAY_RATE * dt);
        if (Math.abs(velocityRef.current) < STOP_EPSILON_PX_S) {
          velocityRef.current = 0;
          cancelRaf();
          return;
        }
        delta = velocityRef.current * dt;
      }

      const unclamped = virtualScrollTopRef.current + delta;
      const nextTop = Math.max(0, Math.min(maxScrollTop, unclamped));
      virtualScrollTopRef.current = nextTop;
      el.scrollTop = nextTop;

      const hitTop = delta < 0 && nextTop <= 0;
      const hitBottom = delta > 0 && nextTop >= maxScrollTop;
      if (hitTop || hitBottom) {
        velocityRef.current = 0;
        tapRemainingRef.current = 0;
        cancelRaf();
        return;
      }

      rafIdRef.current = requestAnimationFrame(step);
    },
    [cancelRaf, scrollContainerRef, stopAllScrolling],
  );

  const ensureRaf = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (rafIdRef.current === null) {
      virtualScrollTopRef.current = el.scrollTop;
      lastFrameMsRef.current = 0;
      rafIdRef.current = requestAnimationFrame(step);
    }
  }, [scrollContainerRef, step]);

  const startContinuousScroll = useCallback(
    (dir: ScrollDirection) => {
      const el = scrollContainerRef.current;
      if (!el) return;
      tweenRef.current = null;
      tapRemainingRef.current = 0;

      const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
      if ((dir < 0 && el.scrollTop <= 0) || (dir > 0 && el.scrollTop >= maxScrollTop)) {
        return;
      }

      const prevTop = heldOrderRef.current[heldOrderRef.current.length - 1];
      heldOrderRef.current = [...heldOrderRef.current.filter((d) => d !== dir), dir];
      if (prevTop !== dir) {
        pressStartMsRef.current = performance.now();
        pressMovedPxRef.current = 0;
        velocityRef.current = dir * Math.max(BASE_SPEED_PX_S, Math.abs(velocityRef.current) * 0.3);
      }
      ensureRaf();
    },
    [ensureRaf, scrollContainerRef],
  );

  const stopContinuousScroll = useCallback(
    (dir?: ScrollDirection) => {
      if (dir === undefined) {
        heldOrderRef.current = [];
        return;
      }
      const wasActive = heldOrderRef.current[heldOrderRef.current.length - 1] === dir;
      heldOrderRef.current = heldOrderRef.current.filter((d) => d !== dir);

      if (wasActive && heldOrderRef.current.length === 0) {
        const elapsedMs = performance.now() - pressStartMsRef.current;
        if (elapsedMs < TAP_MAX_HOLD_MS && pressMovedPxRef.current < TAP_MIN_STEP_PX) {
          tapRemainingRef.current = dir * (TAP_MIN_STEP_PX - pressMovedPxRef.current);
          velocityRef.current = 0;
          ensureRaf();
        }
      } else if (wasActive && heldOrderRef.current.length > 0) {
        pressStartMsRef.current = performance.now();
        pressMovedPxRef.current = 0;
      }
    },
    [ensureRaf],
  );

  const scrollByStep = useCallback(
    (deltaPx: number) => {
      const el = scrollContainerRef.current;
      if (!el) return;
      stopAllScrolling();
      const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
      const nextTop = Math.max(0, Math.min(maxScrollTop, el.scrollTop + deltaPx));
      virtualScrollTopRef.current = nextTop;
      el.scrollTop = nextTop;
      onScrollSyncRef.current?.();
    },
    [scrollContainerRef, stopAllScrolling],
  );

  const pageBy = useCallback(
    (dir: ScrollDirection) => {
      const el = scrollContainerRef.current;
      if (!el) return;
      heldOrderRef.current = [];
      velocityRef.current = 0;
      tapRemainingRef.current = 0;

      const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
      const baseTop = tweenRef.current ? tweenRef.current.targetTop : el.scrollTop;
      const distance = Math.round(el.clientHeight * PAGE_STEP_RATIO);
      const targetTop = Math.max(0, Math.min(maxScrollTop, baseTop + dir * distance));
      if (Math.abs(targetTop - el.scrollTop) < 1) return;

      tweenRef.current = {
        startTop: el.scrollTop,
        targetTop,
        startMs: performance.now(),
        durationMs: PAGE_TWEEN_MS,
      };
      virtualScrollTopRef.current = el.scrollTop;
      ensureRaf();
    },
    [ensureRaf, scrollContainerRef],
  );

  const scrollToTop = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    stopAllScrolling();
    virtualScrollTopRef.current = 0;
    el.scrollTop = 0;
    onScrollSyncRef.current?.();
  }, [scrollContainerRef, stopAllScrolling]);

  const scrollToBottom = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    stopAllScrolling();
    const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
    virtualScrollTopRef.current = maxScrollTop;
    el.scrollTop = maxScrollTop;
    onScrollSyncRef.current?.();
  }, [scrollContainerRef, stopAllScrolling]);

  // Safety listeners: mouse-wheel/scrollbar takeover, Alt+Tab blur, tab hide, unmount
  useEffect(() => {
    const el = scrollContainerRef.current;
    const handleWheel = () => stopAllScrolling();
    const handlePointerDown = (e: PointerEvent) => {
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const onVerticalScrollbar = e.clientX >= rect.left + el.clientLeft + el.clientWidth;
      if (onVerticalScrollbar || tweenRef.current !== null || Math.abs(tapRemainingRef.current) > 0) {
        stopAllScrolling();
      }
    };
    const handleBlur = () => stopAllScrolling();
    const handleVisibilityChange = () => {
      if (document.hidden) stopAllScrolling();
    };

    el?.addEventListener('wheel', handleWheel, { passive: true });
    el?.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      el?.removeEventListener('wheel', handleWheel);
      el?.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopAllScrolling();
    };
  }, [scrollContainerRef, stopAllScrolling]);

  return {
    scrollByStep,
    startContinuousScroll,
    stopContinuousScroll,
    pageBy,
    scrollToTop,
    scrollToBottom,
    stopAllScrolling,
  };
}
