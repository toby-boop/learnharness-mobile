"use client";

import { useSyncExternalStore } from "react";

/**
 * The phone layout switch (mobile fork): portrait phones only. Mirrors
 * Tailwind's `max-md:` variant (`width < 48rem` = 768px) so CSS-only and
 * JS-driven mobile rules flip at the same width. Landscape phones and
 * tablets stay on the desktop layout.
 */
export const MOBILE_QUERY = "(width < 48rem)";

/** Test DOMs (linkedom/happy-dom) and very old engines lack matchMedia:
 *  treat them as desktop. */
const canMatch = () => typeof window !== "undefined" && typeof window.matchMedia === "function";

function subscribe(onChange: () => void) {
	if (!canMatch()) return () => {};
	const mq = window.matchMedia(MOBILE_QUERY);
	mq.addEventListener("change", onChange);
	return () => mq.removeEventListener("change", onChange);
}

function snapshot() {
	return canMatch() && window.matchMedia(MOBILE_QUERY).matches;
}

/** Server render (and hydration) assume desktop; the client flips after. */
function serverSnapshot() {
	return false;
}

export function useIsMobile(): boolean {
	return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

/** Non-hook read for event handlers and effects. */
export function isMobileViewport(): boolean {
	return canMatch() && window.matchMedia(MOBILE_QUERY).matches;
}
