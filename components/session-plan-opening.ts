import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { PluginSurfaceTarget } from "@/src/core";
import { useIsMobile } from "@/lib/use-is-mobile";
import { findSurfaceBoundary } from "./plugin-surface-targets";

export const NATIVE_PLAN_IDENTITY = ["native-plan"] as const;
const noSubscribe = () => () => {};
const noHiddenPlan = () => undefined;

/** A Plan cover is live-only. Only a pinned Plan (with a real source in this
 * exact session) is admitted from layout memory. */
export function useSessionPlanOpening(target: PluginSurfaceTarget | undefined, hasPlan: boolean, sourceReady: boolean) {
	const [opening, setOpening] = useState<{ target: typeof target; restored: boolean } | null>(null);
	const current = opening?.target === target ? opening : null;
	const docked = useRef(false);
	// On phones a pinned Plan may be mounted behind a hidden full-screen
	// sheet. Its chip should bring that tab back, not discard the pin.
	const mobile = useIsMobile();
	const mobilePanel = mobile ? findSurfaceBoundary(target)?.rightPanel : undefined;
	const hiddenPlan = useSyncExternalStore(mobilePanel?.subscribe ?? noSubscribe, () => {
		const state = mobilePanel?.getSnapshot();
		const plan = state?.entries.find(entry => entry.identity?.[0] === NATIVE_PLAN_IDENTITY[0]);
		return plan && (!state?.visible || state.active !== plan.id) ? plan.id : undefined;
	}, noHiddenPlan);
	const open = () => {
		if (hiddenPlan && mobilePanel) mobilePanel.revealEntry(hiddenPlan);
		else setOpening(previous => previous?.target === target ? previous : { target, restored: false });
	};
	const close = useCallback(() => {
		findSurfaceBoundary(target)?.rightPanel?.forgetIntent(NATIVE_PLAN_IDENTITY);
		docked.current = false;
		setOpening(null);
	}, [target]);
	const onDockChange = useCallback((next: boolean) => { docked.current = next; }, []);
	useLayoutEffect(() => {
		const boundary = findSurfaceBoundary(target), panel = boundary?.rightPanel;
		if (!boundary || !panel) return;
		const restore = () => {
			if (boundary.signal.aborted || !panel.isLayoutReady()) return;
			const saved = panel.getLayout().entries.some(entry => entry.id[0] === NATIVE_PLAN_IDENTITY[0]);
			if (!hasPlan) {
				if (sourceReady) {
					if (saved) panel.forgetIntent(NATIVE_PLAN_IDENTITY);
					setOpening(previous => previous?.target === target ? null : previous);
				}
				return;
			}
			if (saved) setOpening(previous => previous?.target === target ? previous : { target, restored: true });
		};
		const off = panel.subscribe(restore);
		restore();
		return off;
	}, [target, hasPlan, sourceReady]);
	const isOpen = current !== null && hasPlan;
	return { open, close, isOpen, isShown: isOpen && !hiddenPlan, isRestored: current?.restored ?? false, docked, onDockChange };
}
