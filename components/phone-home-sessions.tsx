"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { QuestionPreview } from "@/components/question-preview";
import { PHONE_PRIMARY } from "@/components/phone-dock";
import { useServerEvent, useServerResync } from "@/components/server-events";
import { kindCatalog, sessionKindOf } from "@/components/session-kind-catalog";
import { sessionMeta, useSidebar } from "@/components/sidebar";
import { usePlugins } from "@/components/plugins";
import { cn } from "@/lib/utils";
import type { ChatListItem } from "@/src/core";

const RECENT_MAX = 20;
/** One saved change announces itself more than once. */
const REFRESH_DELAY_MS = 250;

function useSessionList(): { chats: ChatListItem[] | null; failed: boolean; refresh: () => void } {
	const [chats, setChats] = useState<ChatListItem[] | null>(null);
	const [failed, setFailed] = useState(false);
	const latest = useRef(0);
	const load = useCallback(async () => {
		const request = ++latest.current;
		try {
			const res = await fetch("/api/chats", { cache: "no-store" });
			if (!res.ok){
				throw new Error(`session list failed (${res.status})`);
			}
			const body = (await res.json()) as { chats: ChatListItem[] };
			if (request === latest.current){
				setChats(body.chats);
				setFailed(false);
			}
		} catch {
			// Keep the last list on screen; say so only when there is none.
			if (request === latest.current){
				setFailed(true);
			}
		}
	}, []);
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	const refresh = useCallback(() => {
		clearTimeout(timer.current);
		timer.current = setTimeout(() => { void load(); }, REFRESH_DELAY_MS);
	}, [load]);
	useEffect(() => {
		void load();
		return () => {
			clearTimeout(timer.current);
			latest.current++;
		};
	}, [load]);
	useServerEvent("chats-changed", refresh);
	useServerEvent("turn-started", refresh);
	useServerEvent("turn-settled", refresh);
	useServerEvent("compaction-changed", refresh);
	useServerResync(refresh);
	return { chats, failed, refresh };
}

/** The phone's home: pick the lesson back up, before the map of it. */
export function PhoneHomeSessions() {
	const router = useRouter();
	const { toggle } = useSidebar();
	const { snapshot } = usePlugins();
	const catalog = useMemo(() => kindCatalog(snapshot), [snapshot]);
	const { chats, failed, refresh } = useSessionList();
	// The list arrives newest first.
	const waiting = chats?.find(chat => (chat.pendingQuestion || chat.pendingProblem) && !chat.busy && !chat.compacting);
	const others = chats?.filter(chat => chat !== waiting) ?? [];
	const open = (chat: ChatListItem) => router.push(`/chat/${encodeURIComponent(chat.id)}`);

	if (!chats){
		return failed ? (
			<div role="alert" className="px-5 pt-6 font-prose text-[17px]">
				Could not load your sessions.
				<button type="button" onClick={refresh} className="ml-2 min-h-11 font-semibold text-[var(--lh-accent)]">Try again</button>
			</div>
		) : <p role="status" className="px-5 pt-6 font-prose text-[17px] text-muted-foreground">Loading sessions…</p>;
	}
	return (
		<div data-testid="phone-home-sessions" className="px-4 pb-4 pt-3 font-prose">
			{waiting && (
				<section aria-label="Waiting for your answer" className="mb-5 rounded-[18px] border border-border bg-card p-4">
					<p className="text-[15px] text-[var(--lh-accent)]">{waiting.pendingQuestion ? "Waiting for your answer" : "Problem waiting"}</p>
					<h2 className="mt-1 text-[22px] font-semibold leading-tight">{waiting.title}</h2>
					{waiting.pendingPrompt && <div className="mt-1.5 text-[17px] text-muted-foreground"><QuestionPreview>{waiting.pendingPrompt}</QuestionPreview></div>}
					<button type="button" onClick={() => open(waiting)} className={cn(PHONE_PRIMARY, "mt-3.5 w-full")}>Continue</button>
				</section>
			)}
			{others.length > 0 && <h2 className="px-1 pb-1 text-[15px] text-muted-foreground">Recent</h2>}
			<ul>
				{others.slice(0, RECENT_MAX).map(chat => (
					<li key={chat.id} className="border-b border-border last:border-b-0">
						<button type="button" onClick={() => open(chat)} className="flex min-h-[58px] w-full flex-col justify-center rounded-md px-1 py-2 text-left active:bg-accent">
							<span className="w-full truncate text-[17px] font-semibold">{chat.title}</span>
							<span className="text-sm text-muted-foreground">{sessionMeta(chat, sessionKindOf(catalog, chat.kind))}</span>
						</button>
					</li>
				))}
			</ul>
			{others.length > RECENT_MAX && <button type="button" onClick={toggle} className="min-h-11 w-full px-1 text-left text-[17px] text-[var(--lh-accent)]">All {chats.length} sessions</button>}
			{chats.length === 0 && <p className="px-1 pt-6 text-[17px] text-muted-foreground">No sessions yet. Say below what you want to learn.</p>}
		</div>
	);
}
