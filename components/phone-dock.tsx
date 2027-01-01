"use client";

import { createContext, useContext, type ReactNode } from "react";
import { MessageCircleQuestionIcon } from "lucide-react";
import { kbdEventForAction } from "@/src/core";
import { cn } from "@/lib/utils";

/** The phone layout's shared controls. Every one is at least 44px tall. */
export const PHONE_PRIMARY = "flex h-12 shrink-0 items-center justify-center rounded-[14px] bg-[var(--lh-accent)] px-5 font-prose text-[17px] font-semibold text-background transition-opacity hover:bg-[var(--lh-accent)] active:opacity-80 disabled:bg-accent disabled:text-muted-foreground disabled:opacity-100";
export const PHONE_SQUARE = "flex size-12 shrink-0 items-center justify-center rounded-[14px] border border-border bg-card text-foreground transition-colors active:bg-accent";

/** What covers the lesson on a phone: the header names it and leads back. */
export interface PhoneScreen {
	label: string;
	back: "Lesson" | "Session";
	close: () => void;
}

/** The page's microphone, placed inside whichever field is on screen. Null on
 *  wide layouts, where it stays in the stats bar. */
export const PhoneMicContext = createContext<ReactNode>(null);

export function PhoneMic() {
	return useContext(PhoneMicContext);
}

export function AskSideQuestionButton({ className }: { className?: string }) {
	return (
		<button
			type="button"
			aria-label="Ask a side question"
			data-testid="phone-side-question"
			onClick={() => window.dispatchEvent(new CustomEvent(kbdEventForAction("toggle-question-thread"), { cancelable: true }))}
			className={cn(PHONE_SQUARE, className)}
		>
			<MessageCircleQuestionIcon aria-hidden="true" className="size-5" />
		</button>
	);
}
