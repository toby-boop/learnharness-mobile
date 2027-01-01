import React, { act } from "react";
(globalThis as Record<string, unknown>).React = React;
import assert from "node:assert/strict";
import { it } from "node:test";
import { StickToBottom } from "use-stick-to-bottom";
import { DockOverlay } from "../components/chat.tsx";
import { AppearanceProvider } from "../components/settings/appearance.tsx";
import { DEFAULT_THEME } from "../src/core/index.ts";
import { mountPluginChrome } from "./helpers/plugin-chrome.tsx";

const noop = () => {};
const refuse = async () => false;

async function createDockFixture({ pending = false, requiresReveal = false }: { pending?: boolean; requiresReveal?: boolean } = {}) {
	const reserves: number[] = [];
	let isAtBottom = true;
	let scrollTop = 600;
	const scrollHeight = 1000;
	const clientHeight = 400;
	let scrollCalls = 0;
	let scroller: HTMLElement | null = null;
	let domWindow!: Window & typeof globalThis;

	const attachScroller = (el: HTMLElement | null) => {
		if (el && el !== scroller) {
			Object.defineProperties(el, {
				scrollTop: {
					configurable: true,
					get: () => scrollTop,
					set: (v: number) => { scrollTop = v; },
				},
				scrollHeight: {
					configurable: true,
					get: () => scrollHeight,
				},
				clientHeight: {
					configurable: true,
					get: () => clientHeight,
				},
			});
		}
		scroller = el;
	};
	// useStickToBottomContext reads scrollRef.current; define the accessor directly
	// because Object.assign would evaluate a getter once while scroller is null.
	const scrollRefProp = Object.assign(
		(el: HTMLElement | null) => attachScroller(el),
		{ current: null as HTMLElement | null },
	);
	Object.defineProperty(scrollRefProp, "current", {
		configurable: true,
		get: () => scroller,
		set: (el: HTMLElement | null) => attachScroller(el),
	});
	const contentRef = { current: null as HTMLElement | null };
	const state = {};
	const scrollToBottom = () => {
		scrollCalls++;
		scrollTop = scrollHeight - clientHeight;
		isAtBottom = true;
		return true;
	};

	const tree = () => (
		<AppearanceProvider initialTheme={DEFAULT_THEME} initialAppearance={{ adaptiveQuestions: false }}>
			<StickToBottom
				instance={{
					isAtBottom,
					escapedFromLock: false,
					scrollRef: scrollRefProp,
					contentRef,
					scrollToBottom,
					stopScroll: noop,
					state,
				} as never}
			>
				<StickToBottom.Content>{null}</StickToBottom.Content>
				<DockOverlay
					pending={pending ? {
						key: "k1",
						messageId: "m1",
						contentIndex: 0,
						toolCallId: "q1",
						tool: "quiz",
						input: { type: "check", question: "Test question?", options: [{ label: "A", text: "One" }, { label: "B", text: "Two" }], correct: "A" },
					} : null}
					practice={null}
					chatId="dock-compact-fixture"
					pluginAvailable={false}
					pluginDismissOnly={false}
					pluginReady
					unreadablePlugin={false}
					reconciliation="ready"
					onPluginMicAvailable={noop}
					onPluginSend={refuse}
					onPluginDismiss={async () => {}}
					onRetrySync={noop}
					onPrepareBuiltin={refuse}
					onBuiltinPendingInput={() => false}
					onPrepareThinking={refuse}
					onPreparePluginQuestion={refuse}
					pendingThinkingInput={false}
					preparing={false}
					preparationStatus={null}
					onSaveQuestionDraft={noop}
					compactionRunning={false}
					onSubmitThinking={noop}
					requiresReveal={requiresReveal}
					readingThinking=""
					readingThinkingRevision={0}
					onReadingThinking={noop}
					phase="teach"
					turns={[]}
					contextTokens={null}
					cliContextWindow={null}
					composer={<textarea data-testid="composer-input" />}
					onSubmitAnswer={noop}
					onModelChange={noop}
					onReserve={(h) => reserves.push(h)}
					onOpenPlan={noop}
					queuedSteers={[]}
				/>
			</StickToBottom>
		</AppearanceProvider>
	);

	class Observer {
		observe() {}
		unobserve() {}
		disconnect() {}
	}
	const savedObserver = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
	const savedRaf = Object.getOwnPropertyDescriptor(globalThis, "requestAnimationFrame");
	const savedDateNow = Date.now;
	let now = 1_000_000;
	Date.now = () => now;
	Object.assign(globalThis, {
		ResizeObserver: Observer,
		requestAnimationFrame: (cb: FrameRequestCallback) => {
			cb(0);
			return 1;
		},
	});
	const restoreGlobals = () => {
		Date.now = savedDateNow;
		if (savedObserver) {
			Object.defineProperty(globalThis, "ResizeObserver", savedObserver);
		} else {
			Reflect.deleteProperty(globalThis, "ResizeObserver");
		}
		if (savedRaf) {
			Object.defineProperty(globalThis, "requestAnimationFrame", savedRaf);
		} else {
			Reflect.deleteProperty(globalThis, "requestAnimationFrame");
		}
	};

	let app: Awaited<ReturnType<typeof mountPluginChrome>>;
	try {
		app = await mountPluginChrome({ activate() {} }, tree(), {
			prepareDom(dom) {
				domWindow = dom.window as unknown as Window & typeof globalThis;
				dom.window.HTMLElement.prototype.getAnimations = () => [];
				dom.window.HTMLElement.prototype.animate = () => ({ playState: "finished", cancel() {}, finished: Promise.resolve() }) as unknown as Animation;
			},
			fetch: async (input) => Response.json(String(input) === "/api/models" ? { providers: [], models: [], slots: {} } : {}),
		});
	} catch (error) {
		restoreGlobals();
		throw error;
	}

	return {
		...app,
		reserves,
		get domWindow() {
			return domWindow;
		},
		get scrollCalls() {
			return scrollCalls;
		},
		async scrollTo(nextTop: number, atBottom: boolean) {
			scrollTop = nextTop;
			isAtBottom = atBottom;
			now += 500;
			await app.render(tree());
			assert.ok(scroller, "scroller element is mounted");
			await act(async () => {
				scroller!.dispatchEvent(new domWindow.Event("scroll"));
			});
		},
		async rerender() {
			await app.render(tree());
		},
		async close() {
			try {
				await app.close();
			} finally {
				restoreGlobals();
			}
		},
	};
}

it("floating dock removes the 96px curtain and collapses to a pill when scrolled up without unmounting or shrinking reserve", async () => {
	const f = await createDockFixture({ pending: true, requiresReveal: true });
	try {
		const overlay = f.document.querySelector(".lh-chat-dock-overlay")!;
		assert.equal(overlay.querySelector(".h-24"), null, "96px gradient curtain is removed");
		const block = overlay.firstElementChild!;
		assert.ok(!block.className.includes("bg-background"), "full-width bg-background is removed from dock block");
		assert.equal(f.document.querySelector('[data-testid="dock-compact-pill"]'), null, "full dock renders at bottom");

		const reserveBefore = f.reserves.length;
		const readingBefore = f.document.querySelector('[data-testid="reading-thinking-field"]');
		assert.ok(readingBefore, "reading thinking field mounted");

		// Scroll up past COLLAPSE_DIST (96px): scrollHeight 1000 - clientHeight 400 - scrollTop 100 = 500px
		await f.scrollTo(100, false);
		const pill = f.document.querySelector('[data-testid="dock-compact-pill"]');
		assert.ok(pill, "compact pill appears when scrolled up");
		assert.equal(f.document.querySelector(".lh-chat-dock-overlay [data-dictation-scope]")?.getAttribute("aria-hidden"), "true", "main dock is visually hidden");
		assert.ok(f.document.querySelector('[data-testid="reading-thinking-field"]'), "reading thinking DOM stays mounted while compacted");
		assert.equal(f.reserves.length, reserveBefore, "compacting does not emit a shrinking reserve update");

		// Clicking Open expands back and scrolls to bottom
		await act(async () => {
			f.document.querySelector<HTMLButtonElement>('[data-testid="dock-compact-open"]')?.click();
		});
		await f.rerender();
		assert.equal(f.document.querySelector('[data-testid="dock-compact-pill"]'), null, "Open dismisses compact pill");
		assert.ok(f.scrollCalls >= 1, "Open scrolls to bottom");
	} finally {
		await f.close();
	}
});

it("chat-mode compact pill Reply action restores the composer and re-compacts on blur while scrolled up", async () => {
	const f = await createDockFixture({ pending: false });
	try {
		await f.scrollTo(100, false);
		assert.ok(f.document.querySelector('[data-testid="dock-compact-pill"]'), "compact pill appears in chat mode");
		const replyBtn = f.document.querySelector<HTMLButtonElement>('[data-testid="dock-compact-reply"]');
		assert.ok(replyBtn, "Reply button renders in chat mode");

		await act(async () => {
			replyBtn.click();
		});
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 10));
		});
		assert.equal(f.document.querySelector('[data-testid="dock-compact-pill"]'), null, "Reply restores full dock");
		assert.equal(f.document.querySelector(".lh-chat-dock-overlay [data-dictation-scope]")?.getAttribute("aria-hidden"), null, "dock aria-hidden cleared");
		const composer = f.document.querySelector<HTMLElement>('[data-testid="composer-input"]');
		assert.ok(composer, "composer stays mounted");

		// Blurring the composer while still scrolled up clears replyOverride and re-compacts.
		await act(async () => {
			composer.dispatchEvent(new f.domWindow.Event("focusout", { bubbles: true }));
		});
		assert.ok(f.document.querySelector('[data-testid="dock-compact-pill"]'), "compact pill returns after composer blur while scrolled up");

		// Scroll back down to bottom restores clean non-compacted state
		await f.scrollTo(600, true);
		assert.equal(f.document.querySelector('[data-testid="dock-compact-pill"]'), null, "no compact pill at bottom");
	} finally {
		await f.close();
	}
});
