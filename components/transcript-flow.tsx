import { Fragment, type ReactNode } from "react";
import { TranscriptRule } from "./transcript-entry";
import { TranscriptStep, type StepRun } from "./transcript-steps";
import type { DockOnlyTranscriptAction } from "./transcript-entry-actions";
import { TranscriptRowActions, type TranscriptEntryDescriptor, type TranscriptPluginActionScope } from "./transcript-plugin-entry-actions";

export type TranscriptEntryKind = "prose" | "work" | "block" | "learner" | "cut" | "attached" | "transient" | "anchor";

type VisibleKind = Exclude<TranscriptEntryKind, "anchor" | "attached">;

function isVisibleKind(kind: TranscriptEntryKind): kind is VisibleKind {
	return kind !== "anchor" && kind !== "attached";
}

export interface TranscriptEntry {
	key: string | number;
	kind: TranscriptEntryKind;
	node: ReactNode;
	/** Use this kind's spacing, but do not commit a prose rule yet. */
	provisional?: boolean;
	/** Reserve a stable wrapper even before an action is available. */
	rail?: boolean;
	descriptor?: TranscriptEntryDescriptor;
	/** Session Structure's exact row destination, independent of plugin actions. */
	overviewId?: string;
	actions?: ReactNode;
	/** Only a native side action at an attached zero-height dock anchor. */
	dockOnlyAction?: DockOnlyTranscriptAction;
}

export interface TranscriptGroup {
	key: string;
	entries: readonly TranscriptEntry[];
	/** Keep action-capable rows mounted when the segment's actions arrive. */
	actionRail?: boolean;
	wrap?: (entries: ReactNode, visible: boolean) => ReactNode;
}

/** Runs of two or more "work" rows that something later has finished. The
 * run at the end of the transcript stays open: it may still be growing. */
function finishedStepRuns(groups: readonly TranscriptGroup[]): Map<TranscriptEntry, StepRun> {
	const runs = new Map<TranscriptEntry, StepRun>();
	let run: TranscriptEntry[] = [];
	let id = "";
	for (const { key: groupKey, entries } of groups){
		for (const entry of entries){
			if (!isVisibleKind(entry.kind)){
				continue;
			}
			if (entry.kind === "work" && !entry.provisional){
				if (!run.length){
					id = JSON.stringify([groupKey, entry.key]);
				}
				run.push(entry);
				continue;
			}
			if (entry.provisional || entry.kind === "transient"){
				continue;
			}
			if (run.length > 1){
				run.forEach((member, index) => runs.set(member, { id, index, count: run.length }));
			}
			run = [];
		}
	}
	return runs;
}

/** Own the seam between visible entries, regardless of provider steps or
 * message containers. A named cut supplies its own whole seam. Plain rules
 * end one run of tutor prose before the next kind of entry, never going into
 * tutor prose. Temporary working cues get space without committing a rule. */
export function renderTranscriptFlow(groups: readonly TranscriptGroup[], pluginActions?: TranscriptPluginActionScope) {
	// Look through temporary traces to find what can commit a seam. A live
	// plan trace ahead of a lasting sibling belongs *below* that prose rule;
	// dropping the trace on its ACK must not pull the rule out of position.
	const commitsRule = (kind: TranscriptEntryKind, provisional?: boolean) =>
		!provisional && isVisibleKind(kind) && kind !== "transient";
	const committed = groups.flatMap(({ entries }) => entries.filter(({ kind, provisional }) => commitsRule(kind, provisional)).map(({ kind }) => kind));
	const stepRuns = finishedStepRuns(groups);
	let nextCommitted = 0;
	let previous: VisibleKind | undefined;
	let precedingDockAction: DockOnlyTranscriptAction | undefined;
	let proseSeamKey = "";
	return groups.map(({ key: groupKey, entries, actionRail, wrap }) => {
		let visible = false;
		const nodes: ReactNode[] = [];
		for (const entry of entries) {
			const { key, kind, node, provisional, rail, descriptor, overviewId, actions, dockOnlyAction } = entry;
			let space: ReactNode;
			const dockNeighbor = isVisibleKind(kind) ? precedingDockAction : undefined;
			if (kind === "attached" || isVisibleKind(kind)) precedingDockAction = dockOnlyAction;
			if (isVisibleKind(kind)) {
				visible = true;
				const lasting = committed[nextCommitted];
				if (previous && kind !== "cut" && previous !== "cut") {
					if (previous === "prose" && lasting !== undefined && lasting !== "prose" && lasting !== "cut") {
						// Key by the seam's prose, not its first visible sibling.
						nodes.push(<TranscriptRule key={proseSeamKey} />);
					} else {
						const sameRun = kind === previous || kind === "transient" || previous === "transient";
						space = <div aria-hidden="true" className={`lh-transcript-space${sameRun ? "" : " lh-transcript-space-change"}`} />;
					}
				}
				previous = kind;
				if (commitsRule(kind, provisional)) nextCommitted++;
				if (kind === "prose") proseSeamKey = `rule:${JSON.stringify([groupKey, key])}`;
			}
			// Keep the row mounted as its rule or actions change.
			const body = rail || (actionRail && (kind === "prose" || kind === "block"))
				? <div className="lh-transcript-action-entry" data-session-overview-entry={overviewId} tabIndex={-1}>{node}
					{(actions || (pluginActions && descriptor)) && <TranscriptRowActions scope={pluginActions} {...descriptor} native={actions} dockNeighbor={dockNeighbor} />}
				</div>
				: node;
			nodes.push(<Fragment key={`row:${key}`}>{kind === "work" ? <TranscriptStep run={stepRuns.get(entry)} space={space}>{body}</TranscriptStep> : <>{space}{body}</>}</Fragment>);
		}
		return <Fragment key={groupKey}>{wrap ? wrap(nodes, visible) : nodes}</Fragment>;
	});
}
