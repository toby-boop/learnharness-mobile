"use client";

import { useSyncExternalStore } from "react";

/** The reading size on phones. Kept on this device, apart from Appearance's
 *  reading font size, so changing one never resizes the other. globals.css
 *  applies --lh-phone-prose-size inside the phone media query only. */
export const PHONE_TEXT_DEFAULT = 18;
export const PHONE_TEXT_MIN = 14;
export const PHONE_TEXT_MAX = 26;
const KEY = "lh:phone-text-size";
const VARIABLE = "--lh-phone-prose-size";
const listeners = new Set<() => void>();
let current: number | undefined;

const clampSize = (size: number) => Math.min(PHONE_TEXT_MAX, Math.max(PHONE_TEXT_MIN, Math.round(size)));

function read(): number {
	if (current !== undefined) {
		return current;
	}
	let stored = Number.NaN;
	try {
		stored = Number.parseFloat(window.localStorage.getItem(KEY) ?? "");
	} catch { /* storage is blocked: the default applies */ }
	current = Number.isFinite(stored) ? clampSize(stored) : PHONE_TEXT_DEFAULT;
	return current;
}

/** Apply the saved size to the page (once per load, by the sidebar provider). */
export function applyPhoneTextSize(): void {
	document.documentElement.style.setProperty(VARIABLE, `${read()}px`);
}

export function setPhoneTextSize(size: number): void {
	current = clampSize(size);
	try {
		window.localStorage.setItem(KEY, String(current));
	} catch { /* this page load only */ }
	applyPhoneTextSize();
	for (const listener of listeners) {
		listener();
	}
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => { listeners.delete(listener); };
}

export function usePhoneTextSize(): number {
	return useSyncExternalStore(subscribe, read, () => PHONE_TEXT_DEFAULT);
}
