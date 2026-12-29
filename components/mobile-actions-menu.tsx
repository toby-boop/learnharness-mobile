"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { BookOpenIcon, MoreVerticalIcon } from "lucide-react";
import { MenuShell } from "@/components/menu-shell";
import { useSettingsDialog } from "@/components/settings/settings-dialog.tsx";
import { useInteractionLayers } from "@/components/interaction-layers";
import { kbdEventForAction, type KeyAction } from "@/src/core";

/**
 * The phone stand-in for the keyboard (mobile fork): a "⋮" button in the
 * session top bar, rendered only below the md breakpoint, that fires the
 * same window events the global shortcuts dispatch
 * (keyboard-shortcuts.tsx). Surfaces that are not mounted simply don't
 * hear the event, exactly like the keyboard path.
 */

const ITEMS: { action: KeyAction; label: string }[] = [
	{ action: "open-model-picker", label: "Model…" },
	{ action: "cycle-thinking", label: "Cycle thinking level" },
	{ action: "toggle-question-thread", label: "Ask a side question" },
	{ action: "find", label: "Find in session" },
	{ action: "toggle-user-thinking", label: "Toggle your thinking" },
	{ action: "toggle-why", label: "Toggle Why" },
	{ action: "toggle-agent-thinking", label: "Toggle agent thinking" },
	{ action: "toggle-dictation", label: "Dictation" },
	{ action: "rename-session", label: "Rename session" },
];

/** The event name each item fires — exported for tests. */
export function mobileActionEvent(action: KeyAction): string {
	// The shortcut handler fires cycle-thinking under its own literal name.
	return action === "cycle-thinking" ? "lh:kbd-cycle-thinking" : kbdEventForAction(action);
}

export function MobileActionsMenu({ onRename, onRead, children }: {
	onRename: () => void;
	onRead: () => void;
	children?: ReactNode;
}) {
	const [open, setOpen] = useState(false);
	const anchorRef = useRef<HTMLButtonElement>(null);
	const interactions = useInteractionLayers();
	const { open: openSettings } = useSettingsDialog();

	useEffect(() => {
		if (!open) return;
		const onPointerDown = (e: PointerEvent) => {
			const target = e.target as Node;
			if (target instanceof Element && target.closest("[data-lh-menu]")) return;
			if (anchorRef.current?.contains(target)) return;
			setOpen(false);
		};
		document.addEventListener("pointerdown", onPointerDown);
		return () => document.removeEventListener("pointerdown", onPointerDown);
	}, [open, interactions]);

	const run = (action: KeyAction) => {
		// Release popup ownership before dispatch, within the same tap.
		// Waiting a frame here can retire the Back entry between the menu
		// and its replacement, and breaks keyboard focus on mobile Safari.
		flushSync(() => setOpen(false));
		anchorRef.current?.focus({ preventScroll: true });
		if (action === "rename-session") {
			onRename();
			return;
		}
		window.dispatchEvent(new CustomEvent(mobileActionEvent(action), { cancelable: true }));
	};

	return (
		<>
			<button
				ref={anchorRef}
				type="button"
				aria-label="More actions"
				aria-expanded={open}
				data-testid="mobile-actions"
				onClick={() => setOpen((v) => !v)}
				className="sticky right-0 flex size-10 shrink-0 items-center justify-center rounded-md bg-background text-muted-foreground hover:bg-accent hover:text-foreground md:hidden"
			>
				<MoreVerticalIcon className="size-4" />
			</button>
			{open && (
				<MenuShell
					anchorRef={anchorRef}
					testid="mobile-actions-menu"
					mobileSheetTitle="More actions"
					preferredSide="down"
					align="right"
					onClose={() => {
						setOpen(false);
						return "closed";
					}}
					menuClass="flex w-60 flex-col gap-0.5 rounded-xl border bg-card p-2 text-sm shadow-xl"
				>
					<button type="button" data-testid="mobile-action-read"
						className="flex items-center gap-2 rounded-lg px-2.5 py-2.5 text-left text-foreground hover:bg-accent"
						onClick={() => { setOpen(false); onRead(); }}>
						<BookOpenIcon className="size-4" aria-hidden="true" />
						Reading mode
					</button>
					{ITEMS.map((item) => (
						<button
							key={item.action}
							type="button"
							data-testid={`mobile-action-${item.action}`}
							onClick={() => run(item.action)}
							className="flex items-center rounded-lg px-2.5 py-2.5 text-left text-foreground transition-colors hover:bg-accent"
						>
							{item.label}
						</button>
					))}
					{children}
					<div className="my-0.5 border-t border-border/60" aria-hidden="true" />
					<button
						type="button"
						data-testid="mobile-action-settings"
						onClick={() => {
							setOpen(false);
							openSettings();
						}}
						className="flex items-center rounded-lg px-2.5 py-2.5 text-left text-foreground transition-colors hover:bg-accent"
					>
						Settings
					</button>
				</MenuShell>
			)}
		</>
	);
}
