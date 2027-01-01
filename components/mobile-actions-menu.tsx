"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { BookOpenIcon, ChevronRightIcon, ListTreeIcon, MoreHorizontalIcon, SearchIcon, WaypointsIcon } from "lucide-react";
import { toggleAllDisclosures, kindOpen } from "@/components/disclosure-store";
import { MenuShell } from "@/components/menu-shell";
import { useAppearance } from "@/components/settings/appearance";
import { useSettingsDialog } from "@/components/settings/settings-dialog.tsx";
import { useInteractionLayers } from "@/components/interaction-layers";
import { PHONE_TEXT_MAX, PHONE_TEXT_MIN, setPhoneTextSize, usePhoneTextSize } from "@/lib/phone-text-size";
import { cn } from "@/lib/utils";
import { kbdEventForAction, type DisclosureKind, type KeyAction } from "@/src/core";

/**
 * The phone's session tools (mobile fork): everything the wide layout keeps
 * in the top bar, the stats bar and the keyboard, in one sheet behind "⋯".
 * Actions fire the same window events the global shortcuts dispatch
 * (keyboard-shortcuts.tsx). Surfaces that are not mounted simply don't hear
 * the event, exactly like the keyboard path.
 */

/** Opens the thinking-level menu; the keyboard only cycles it. */
export const OPEN_THINKING_MENU_EVENT = "lh:open-thinking-menu";
/** Opens the session's costs, cache rate and turns. */
export const OPEN_SESSION_STATS_EVENT = "lh:open-session-stats";

const SHOW_IN_LESSON: { kind: DisclosureKind; label: string }[] = [
	{ kind: "why", label: "Why" },
	{ kind: "userThinking", label: "My thinking" },
	{ kind: "agentThinking", label: "Agent thinking" },
];

/** One large tile in the sheet's top row. */
export const PHONE_TILE = "flex h-[70px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-[14px] border border-border bg-background px-1 text-[15px] text-foreground active:bg-accent disabled:opacity-40 [&_svg]:size-5";
const ROW = "flex min-h-[46px] w-full items-center gap-3 rounded-lg px-2.5 text-left text-[17px] text-foreground active:bg-accent";
const SECTION = "flex min-h-11 items-center justify-between gap-3 px-2.5 text-[17px]";

/** The event name each item fires — exported for tests. */
export function mobileActionEvent(action: KeyAction): string {
	// The shortcut handler fires cycle-thinking under its own literal name.
	return action === "cycle-thinking" ? "lh:kbd-cycle-thinking" : kbdEventForAction(action);
}

function TextSizeControl() {
	const size = usePhoneTextSize();
	const step = "h-11 w-14 rounded-[10px] border border-border bg-background font-semibold active:bg-accent disabled:opacity-40";
	return (
		<div className={SECTION} role="group" aria-label="Text size">
			<span>Text size</span>
			<span className="flex items-center gap-2">
				<button type="button" className={step} aria-label="Smaller text" disabled={size <= PHONE_TEXT_MIN} onClick={() => setPhoneTextSize(size - 1)}>A−</button>
				<output className="w-7 text-center tabular-nums" data-testid="phone-text-size">{size}</output>
				<button type="button" className={step} aria-label="Larger text" disabled={size >= PHONE_TEXT_MAX} onClick={() => setPhoneTextSize(size + 1)}>A+</button>
			</span>
		</div>
	);
}

function ShowInLesson() {
	const { expandByDefault } = useAppearance().appearance;
	const [, refresh] = useState(0);
	return (
		<div className="px-2.5 pb-1" role="group" aria-label="Show in lesson">
			<div className="pb-1.5 pt-1 text-[15px] text-muted-foreground">Show in lesson</div>
			<div className="grid grid-cols-3 gap-2">
				{SHOW_IN_LESSON.map(({ kind, label }) => {
					const shown = kindOpen(kind, expandByDefault[kind]);
					return (
						<button key={kind} type="button" aria-pressed={shown} data-testid={`mobile-show-${kind}`}
							onClick={() => {
								toggleAllDisclosures(kind, expandByDefault[kind]);
								refresh(n => n + 1);
							}}
							className={cn("h-11 rounded-[10px] border px-1 text-[15px]",
								shown ? "border-[var(--lh-accent)] bg-[color-mix(in_oklab,var(--lh-accent)_22%,transparent)] font-semibold text-foreground" : "border-border bg-background text-muted-foreground")}>
							{label}
						</button>
					);
				})}
			</div>
		</div>
	);
}

export function MobileActionsMenu({ title = "More actions", onRename, onRead, onFind, onOpenPlan, onOpenStructure, pluginTiles, modelLabel, usage, children }: {
	/** The session's name, heading the sheet. */
	title?: string;
	onRename: () => void;
	onRead: () => void;
	/** Runs before Find opens, to uncover the lesson it searches. */
	onFind?: () => void;
	/** Absent until the session has a plan. */
	onOpenPlan?: () => void;
	/** Absent outside teaching sessions. Receives the button to return focus to. */
	onOpenStructure?: (opener: HTMLButtonElement) => void;
	/** Plugin top-bar actions as tiles; call `close` before running one. */
	pluginTiles?: (close: () => void) => ReactNode;
	modelLabel?: string;
	usage?: ReactNode;
	children?: ReactNode;
}) {
	const [open, setOpen] = useState(false);
	const anchorRef = useRef<HTMLButtonElement>(null);
	const interactions = useInteractionLayers();
	const { open: openSettings } = useSettingsDialog();

	useEffect(() => {
		if (!open){
			return;
		}
		const onPointerDown = (e: PointerEvent) => {
			const target = e.target as Node;
			if (target instanceof Element && target.closest("[data-lh-menu]")){
				return;
			}
			if (anchorRef.current?.contains(target)){
				return;
			}
			setOpen(false);
		};
		document.addEventListener("pointerdown", onPointerDown);
		return () => document.removeEventListener("pointerdown", onPointerDown);
	}, [open, interactions]);

	// Release popup ownership before acting, within the same tap. Waiting a
	// frame here can retire the Back entry between the menu and its
	// replacement, and breaks keyboard focus on mobile Safari.
	const close = () => {
		flushSync(() => setOpen(false));
		anchorRef.current?.focus({ preventScroll: true });
	};
	const fire = (event: string) => {
		close();
		window.dispatchEvent(new CustomEvent(event, { cancelable: true }));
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
				className="flex size-11 shrink-0 items-center justify-center rounded-md text-foreground active:bg-accent md:hidden"
			>
				<MoreHorizontalIcon className="size-6" />
			</button>
			{open && (
				<MenuShell
					anchorRef={anchorRef}
					testid="mobile-actions-menu"
					mobileSheetTitle={title}
					preferredSide="down"
					align="right"
					onClose={() => {
						setOpen(false);
						return "closed";
					}}
					menuClass="flex w-60 flex-col gap-1 rounded-xl border bg-card p-2 font-prose text-sm shadow-xl"
				>
					<div className="grid grid-cols-4 gap-2 py-2" data-testid="mobile-action-tiles">
						{onOpenPlan && <button type="button" data-testid="mobile-action-plan" className={PHONE_TILE} onClick={() => { close(); onOpenPlan(); }}>
							<WaypointsIcon aria-hidden="true" />Plan
						</button>}
						{onOpenStructure && <button type="button" data-testid="mobile-action-structure" className={PHONE_TILE} onClick={() => { close(); onOpenStructure(anchorRef.current!); }}>
							<ListTreeIcon aria-hidden="true" />Structure
						</button>}
						{pluginTiles?.(close)}
						<button type="button" data-testid="mobile-action-find" className={PHONE_TILE} onClick={() => { onFind?.(); fire(mobileActionEvent("find")); }}>
							<SearchIcon aria-hidden="true" />Find
						</button>
					</div>
					<TextSizeControl />
					<ShowInLesson />
					<div className="my-1 border-t border-border/60" aria-hidden="true" />
					<button type="button" data-testid="mobile-action-read" className={ROW} onClick={() => { setOpen(false); onRead(); }}>
						<BookOpenIcon className="size-5 text-muted-foreground" aria-hidden="true" />Reading mode
					</button>
					<button type="button" data-testid="mobile-action-toggle-question-thread" className={ROW} onClick={() => fire(mobileActionEvent("toggle-question-thread"))}>
						Ask a side question
					</button>
					<button type="button" data-testid="mobile-action-open-model-picker" className={ROW} onClick={() => fire(mobileActionEvent("open-model-picker"))}>
						Model<span className="ml-auto min-w-0 truncate text-[15px] text-muted-foreground">{modelLabel}</span>
						<ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
					</button>
					<button type="button" data-testid="mobile-action-thinking-level" className={ROW} onClick={() => fire(OPEN_THINKING_MENU_EVENT)}>
						Thinking level<ChevronRightIcon className="ml-auto size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
					</button>
					{usage && <button type="button" data-testid="mobile-action-usage" className={ROW} onClick={() => fire(OPEN_SESSION_STATS_EVENT)}>
						Usage{usage}<ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
					</button>}
					{children}
					<button type="button" data-testid="mobile-action-rename-session" className={ROW} onClick={() => { close(); onRename(); }}>
						Rename session
					</button>
					<button type="button" data-testid="mobile-action-settings" className={ROW} onClick={() => { setOpen(false); openSettings(); }}>
						Settings
					</button>
				</MenuShell>
			)}
		</>
	);
}
