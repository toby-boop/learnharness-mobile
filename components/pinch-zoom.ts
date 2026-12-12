"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * Two-finger pinch for the wheel-zoom overlays (mobile fork): the plan
 * popup and the session overlays (plan focus, mermaid focus) zoom on
 * `wheel` only, and their viewports are `touch-none`, so on a phone the
 * browser's own pinch is suppressed and nothing zooms. This listens to
 * native touch events and reports each step as a zoom factor around the
 * fingers' midpoint (viewport-relative), the same shape the wheel path
 * feeds into zoomedGraphView. One-finger panning stays with the overlays'
 * pointer handlers; `onPinchStart` lets them drop an in-flight drag so the
 * two gestures never fight.
 */

/** Pure: distance and midpoint of two touch points. Exported for tests. */
export function pinchGeometry(a: { clientX: number; clientY: number }, b: { clientX: number; clientY: number }) {
	return {
		distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
		mid: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 },
	};
}

export function usePinchZoom(
	ref: RefObject<HTMLElement | null>,
	onZoom: (factor: number, focus: { x: number; y: number }) => void,
	onPinchStart?: () => void,
): void {
	const onZoomRef = useRef(onZoom);
	onZoomRef.current = onZoom;
	const onStartRef = useRef(onPinchStart);
	onStartRef.current = onPinchStart;
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		let last: number | null = null;
		const start = (e: TouchEvent) => {
			const a = e.touches.item(0), b = e.touches.item(1);
			if (e.touches.length !== 2 || !a || !b) return;
			last = pinchGeometry(a, b).distance;
			onStartRef.current?.();
		};
		const move = (e: TouchEvent) => {
			const a = e.touches.item(0), b = e.touches.item(1);
			if (last === null || e.touches.length !== 2 || !a || !b) return;
			e.preventDefault();
			const { distance, mid } = pinchGeometry(a, b);
			if (last > 0 && distance > 0) {
				const rect = el.getBoundingClientRect();
				onZoomRef.current(distance / last, { x: mid.x - rect.left, y: mid.y - rect.top });
			}
			last = distance;
		};
		const end = (e: TouchEvent) => {
			if (e.touches.length < 2) last = null;
		};
		el.addEventListener("touchstart", start, { passive: true });
		el.addEventListener("touchmove", move, { passive: false });
		el.addEventListener("touchend", end);
		el.addEventListener("touchcancel", end);
		return () => {
			el.removeEventListener("touchstart", start);
			el.removeEventListener("touchmove", move);
			el.removeEventListener("touchend", end);
			el.removeEventListener("touchcancel", end);
		};
	}, [ref]);
}
