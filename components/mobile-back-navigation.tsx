"use client";

import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useInteractionLayers, type InteractionLayersController } from "./interaction-layers";

type Dismiss = () => void;
type Register = (dismiss: Dismiss, aboveView: boolean) => () => void;
const RegisterBack = createContext<Register | null>(null);

/** Non-modal surfaces (drawer, docked panel, search and reading mode).
 * Dialogs and menus already register with the shared interaction stack. */
export function useMobileBackDismiss(open: boolean, dismiss: Dismiss, aboveView = false) {
	const register = useContext(RegisterBack);
	const latest = useRef(dismiss);
	useLayoutEffect(() => { latest.current = dismiss; });
	useLayoutEffect(() => {
		if (open && register) return register(() => latest.current(), aboveView);
	}, [open, register, aboveView]);
}

/** When a drawer selection navigates, Next can replace the temporary
 * entry directly, leaving the original session one Back away. */
export function takeMobileBackEntry(href: string) {
	const history = window.history;
	if (!history?.state?.lhMobileOverlay || new URL(href, window.location.href).href === window.location.href) return false;
	const state = { ...history.state };
	delete state.lhMobileOverlay;
	history.replaceState(state, "");
	return true;
}

export function createMobileBackStack(layers: InteractionLayersController) {
	const exits = new Map<Dismiss, boolean>();
	const current = (): Dismiss | undefined => {
		const top = layers.getTopLayer();
		const last = Array.from(exits.keys()).at(-1);
		if (top && !(top.kind === "view" && last && exits.get(last))) {
			return () => layers.requestClose(top.id, "escape");
		}
		return last;
	};
	let changed = () => {};
	const register: Register = (dismiss, aboveView) => {
		exits.set(dismiss, aboveView);
		changed();
		return () => { exits.delete(dismiss); changed(); };
	};

	function listen(win: Window) {
		const { history, location } = win;
		if (!history?.pushState) return;
		let url: string | undefined;
		let retiring = false;
		let frame: number | undefined;
		// One same-URL entry, even for a menu inside a drawer. Reconcile
		// after a commit so replacing a popup does not traverse history.
		const sync = () => {
			frame = undefined;
			if (retiring) return;
			if (url && (url !== location.href || !history.state?.lhMobileOverlay)) url = undefined;
			if (current()) {
				if (!url) {
					if (!history.state?.lhMobileOverlay) history.pushState({ ...history.state, lhMobileOverlay: true }, "");
					url = location.href;
				}
			} else if (url) {
				retiring = true;
				history.back();
			}
		};
		const schedule = () => {
			if (frame === undefined) frame = win.requestAnimationFrame(sync);
		};
		const onPop = (event: PopStateEvent) => {
			const ours = url === location.href && !event.state?.lhMobileOverlay;
			url = undefined;
			const release = retiring;
			retiring = false;
			if (!ours) return;
			// A local dismissal must not re-run Next navigation or jump back
			// to the hash that originally opened this session.
			event.stopImmediatePropagation();
			if (!release) current()?.();
			schedule();
		};
		changed = schedule;
		const unsubscribe = layers.subscribe(schedule);
		win.addEventListener("popstate", onPop, true);
		schedule();
		return () => {
			changed = () => {};
			unsubscribe();
			win.removeEventListener("popstate", onPop, true);
			if (frame !== undefined) win.cancelAnimationFrame(frame);
			if (url === location.href && history.state?.lhMobileOverlay && !retiring) history.back();
		};
	}
	return { register, listen };
}

export function MobileBackNavigation({ mobile, children }: { mobile: boolean; children: ReactNode }) {
	const layers = useInteractionLayers();
	const [stack] = useState(() => createMobileBackStack(layers));
	useLayoutEffect(() => {
		if (mobile) return stack.listen(window);
	}, [mobile, stack]);
	return <RegisterBack.Provider value={mobile ? stack.register : null}>{children}</RegisterBack.Provider>;
}
