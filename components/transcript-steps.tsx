"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/lib/use-is-mobile";
import { blurAfterPointerClick } from "./focus-hygiene";
import { useDisclosure } from "./disclosure-store";
import { TranscriptChevron, transcriptDisclosureTriggerClass } from "./transcript-entry";

/** A row's place in a finished run of the tutor's own steps. */
export interface StepRun {
	id: string;
	index: number;
	count: number;
}

// The rows of one run can sit in different messages, so the open state lives
// outside them. It lasts until the page reloads, like every disclosure.
const openRuns = new Set<string>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => { listeners.delete(listener); };
};

function toggleRun(id: string) {
	if (!openRuns.delete(id)){
		openRuns.add(id);
	}
	for (const listener of listeners){
		listener();
	}
}

/** Folds a run of thinking and tool rows behind one line on wide screens.
 *  The rows stay mounted, so each keeps its own open state. Opening all
 *  thinking (Appearance or the keyboard) opens the runs too. */
export function TranscriptStep({ run, space, children }: { run: StepRun | undefined; space: ReactNode; children: ReactNode }) {
	const mobile = useIsMobile();
	const [thinkingOpen] = useDisclosure("agentThinking");
	const opened = useSyncExternalStore(subscribe, () => !!run && openRuns.has(run.id), () => false);
	const open = opened || thinkingOpen;
	const folds = !!run && !mobile;
	const first = folds && run.index === 0;
	const hidden = folds && !open;
	// One shape for every case: a row must not remount when its run ends.
	return <>
		{first && space}
		{first && <button
			type="button"
			data-testid="transcript-steps"
			aria-expanded={open}
			disabled={thinkingOpen}
			onClick={event => {
				toggleRun(run.id);
				blurAfterPointerClick(event);
			}}
			className={cn(transcriptDisclosureTriggerClass, "font-medium uppercase tracking-wide")}
		>
			{run.count} steps
			<TranscriptChevron />
		</button>}
		<div hidden={hidden} className={hidden ? undefined : "contents"}>
			{first ? <div aria-hidden="true" className="lh-transcript-space" /> : space}
			{children}
		</div>
	</>;
}
