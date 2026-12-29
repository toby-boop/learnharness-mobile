"use client";

import { useSyncExternalStore } from "react";

/** Match the phone variants in globals.css, including short landscape windows. */
export const MOBILE_QUERY = "(width < 48rem), (width < 64rem) and (height <= 30rem)";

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
