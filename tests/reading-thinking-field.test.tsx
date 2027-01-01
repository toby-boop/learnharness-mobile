import React, { act } from "react";
(globalThis as Record<string, unknown>).React = React;
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseHTML } from "linkedom";
import { ReadingThinkingField } from "../components/reading-thinking.tsx";

function mountDom() {
	const dom = parseHTML("<html><body><main></main></body></html>");
	const globals = {
		window: dom.window,
		document: dom.document,
		Element: dom.window.Element,
		HTMLElement: dom.window.HTMLElement,
		Node: dom.window.Node,
		IS_REACT_ACT_ENVIRONMENT: true,
		requestAnimationFrame: (cb: FrameRequestCallback) => {
			cb(0);
			return 1;
		},
		cancelAnimationFrame: () => {},
	};
	const saved = new Map(Object.keys(globals).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
	Object.assign(globalThis, globals);
	return {
		dom,
		root: createRoot(dom.document.querySelector("main")!),
		restore() {
			for (const [k, d] of saved) {
				if (d) {
					Object.defineProperty(globalThis, k, d);
				} else {
					Reflect.deleteProperty(globalThis, k);
				}
			}
		},
	};
}

describe("the reading-thinking field (owner round, 2026-10-07)", () => {
	it("carries vertical padding — the 1px-scrollbar absorption", () => {
		const html = renderToStaticMarkup(
			<ReadingThinkingField value="" revision={0} onChange={() => {}} claim={false} />,
		);
		// The fix (empirically diagnosed): Source Sans 3's font box (22px at
		// 16px) exceeds lh-input's 20px line box by 1px; Chromium counts that
		// in scrollHeight and a zero-padding field-sizing textarea becomes a
		// permanent 1px scroll (a bar shown empty AND at every expansion below
		// max-h). py-0.5 absorbs it — the composer/dock fields get the same
		// absorption implicitly from py-2. Line-height stays 1.25 (caret law).
		assert.ok(html.includes("py-0.5"), "the vertical padding is on the textarea");
		// The cap survives: growth past max-h-40 still scrolls honestly.
		assert.ok(html.includes("max-h-40"), "the 160px growth cap stays");
		assert.ok(html.includes('data-testid="reading-thinking-chip"'), "collapsed chip renders when empty");
	});

	it("collapses to a chip when empty and expands on chip click, input focus, or non-empty value", async () => {
		const env = mountDom();
		try {
			await act(async () => {
				env.root.render(<ReadingThinkingField value="" revision={0} onChange={() => {}} claim={false} />);
			});
			const chip = env.dom.document.querySelector<HTMLButtonElement>('[data-testid="reading-thinking-chip"]');
			const input = env.dom.document.querySelector<HTMLElement>('[data-testid="reading-thinking-field"] [data-file-path-input]');
			assert.ok(chip, "chip is shown when empty and unfocused");
			assert.ok(input, "PathInput stays mounted while collapsed");
			assert.ok(input.parentElement?.className.includes("sr-only"), "input wrapper is visually hidden");

			await act(async () => {
				chip.click();
			});
			assert.equal(env.dom.document.querySelector('[data-testid="reading-thinking-chip"]'), null, "chip hides after click");
			assert.ok(!input.parentElement?.className.includes("sr-only"), "input wrapper becomes visible");

			await act(async () => {
				input.dispatchEvent(new env.dom.window.Event("focusout", { bubbles: true }));
			});
			assert.ok(env.dom.document.querySelector('[data-testid="reading-thinking-chip"]'), "blurring empty field collapses back to chip");

			await act(async () => {
				input.dispatchEvent(new env.dom.window.Event("focusin", { bubbles: true }));
			});
			assert.equal(env.dom.document.querySelector('[data-testid="reading-thinking-chip"]'), null, "focusing hidden input expands field");

			await act(async () => {
				env.root.render(<ReadingThinkingField value="keep note" revision={1} onChange={() => {}} claim={false} />);
			});
			await act(async () => {
				input.dispatchEvent(new env.dom.window.Event("focusout", { bubbles: true }));
			});
			assert.equal(env.dom.document.querySelector('[data-testid="reading-thinking-chip"]'), null, "non-empty draft stays expanded after blur");
		} finally {
			await act(async () => {
				env.root.unmount();
			});
			env.restore();
		}
	});
});
