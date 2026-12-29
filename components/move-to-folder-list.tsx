"use client";

import type { SourceOrganization } from "@/src/core";
import { cn } from "@/lib/utils";

/** The "Move to folder…" choices (mobile fork — touch has no drag and
 *  drop): every folder in tree order, siblings by name, with its depth for
 *  indentation. Pure — exported for tests. */
export function folderMoveOptions(organization: SourceOrganization): { id: string; name: string; depth: number }[] {
	const out: { id: string; name: string; depth: number }[] = [];
	const walk = (parentId: string | null, depth: number) => {
		const children = organization.folders
			.filter((f) => f.parentId === parentId)
			.sort((a, b) => a.name.localeCompare(b.name));
		for (const f of children) {
			out.push({ id: f.id, name: f.name, depth });
			walk(f.id, depth + 1);
		}
	};
	walk(null, 0);
	return out;
}

export const MOVE_FOLDER_ITEM = "flex items-center rounded-lg px-2.5 py-1.5 text-left text-foreground transition-colors hover:bg-accent max-md:py-2.5 max-md:text-sm";

/** The move list shared by the sidebar and Chains menus (mobile fork). */
export function MoveToFolderList({ organization, current, canMove, onMove, onBack }: {
	organization: SourceOrganization;
	current: string | null;
	canMove: (parentId: string | null) => boolean;
	onMove: (parentId: string | null) => void;
	onBack: () => void;
}) {
	const options = folderMoveOptions(organization);
	return (
		<>
			<button type="button" data-testid="ctx-move-back" onClick={onBack} className={cn(MOVE_FOLDER_ITEM, "text-muted-foreground")}>
				‹ Back
			</button>
			<div className="my-0.5 border-t border-border/60" aria-hidden="true" />
			<button type="button" data-testid="ctx-move-root" disabled={current === null || !canMove(null)} onClick={() => onMove(null)}
				className={cn(MOVE_FOLDER_ITEM, "disabled:opacity-40")}>
				No folder
			</button>
			{options.map((o) => (
				<button key={o.id} type="button" data-testid={`ctx-move-${o.id}`} disabled={o.id === current || !canMove(o.id)} onClick={() => onMove(o.id)}
					className={cn(MOVE_FOLDER_ITEM, "disabled:opacity-40")} style={{ paddingLeft: `min(${10 + o.depth * 14}px, 40%)` }}>
					<span className="min-w-0 truncate">{o.name}</span>
				</button>
			))}
		</>
	);
}
