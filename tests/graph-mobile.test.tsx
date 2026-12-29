import assert from "node:assert/strict";
import { it, type TestContext } from "node:test";
import { parseHTML } from "linkedom";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime.js";
import React, { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { DeleteNodeDialog } from "../components/delete-node-dialog.tsx";
import { GraphChromeRow, GraphNodeDetails } from "../components/graph-view.tsx";
import { InteractionLayersProvider } from "../components/interaction-layers.tsx";
import { DEFAULT_RENDER_SETTINGS } from "../src/core/render-settings.ts";
import { installModalDom } from "./modal-dom.ts";

function fixture(t: TestContext) {
	const dom = parseHTML("<html><head></head><body><main></main></body></html>");
	const media = new dom.window.EventTarget();
	let mobile = true;
	const globals = {
		React, window: dom.window, self: dom.window, document: dom.document, Element: dom.window.Element,
		HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true,
		matchMedia: () => Object.assign(media, { matches: mobile }),
		getSelection: () => ({ anchorNode: null, anchorOffset: 0, focusNode: null, focusOffset: 0 }),
	};
	const saved = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
	Object.assign(globalThis, globals);
	const restore = installModalDom(dom);
	const root = createRoot(document.querySelector("main")!);
	const router = { bfcacheId: "graph", back() {}, forward() {}, refresh() {}, push() {}, replace() {}, prefetch() {} };
	t.after(async () => {
		await act(async () => root.unmount());
		await new Promise(resolve => setTimeout(resolve, 5));
		restore();
		for (const [key, descriptor] of saved) {
			if (descriptor) Object.defineProperty(globalThis, key, descriptor);
			else Reflect.deleteProperty(globalThis, key);
		}
	});
	return {
		async mount(children: React.ReactNode) {
			await act(async () => root.render(<InteractionLayersProvider>
				<AppRouterContext.Provider value={router}>{children}</AppRouterContext.Provider>
			</InteractionLayersProvider>));
		},
		async resize(phone: boolean) {
			mobile = phone;
			await act(async () => { media.dispatchEvent(new dom.window.Event("change")); });
		},
		async press(target: EventTarget, key: string, isComposing = false) {
			const event = new dom.window.Event("keydown", { bubbles: true, cancelable: true });
			Object.assign(event, { key, isComposing });
			await act(async () => { target.dispatchEvent(event); });
			return event;
		},
	};
}

it("phone search keeps the current filter and ignores Enter during text composition", async t => {
	const f = fixture(t);
	const input = React.createRef<HTMLInputElement>();
	await f.mount(<GraphChromeRow isEmpty={false} importing={false} noMatch={false} query="điện tích"
		searchInputRef={input} settings={DEFAULT_RENDER_SETTINGS} onQuery={() => assert.fail("filter lost")}
		onOpenChains={() => {}} onImportFiles={() => {}} changeSettings={() => {}} />);
	const field = input.current!;
	assert.equal(field.type, "search");
	const blur = t.mock.method(field, "blur", () => {});
	await act(async () => field.focus());
	await f.press(field, "Enter", true);
	assert.equal(blur.mock.callCount(), 0);
	await f.press(field, "Enter");
	await f.press(field, "Escape");
	assert.equal(blur.mock.callCount(), 2);
	assert.equal(field.value, "điện tích");
	await f.resize(false);
	await f.press(field, "Enter");
	assert.equal(blur.mock.callCount(), 2, "desktop search keeps focus");
});

it("phone details preserve provenance, survive cancelling deletion and switch back to the desktop card", async t => {
	const f = fixture(t);
	const node = { id: "n1", name: "Charge", statement: "A **property** of matter.", createdAt: "now",
		aliases: [], provenance: [{ chatId: "chat1", messageId: "msg1" }] };
	const containerRef = { current: document.createElement("div") };
	function Harness() {
		const [visible, setVisible] = useState(true);
		const [deleting, setDeleting] = useState(false);
		return <>
			<DeleteNodeDialog nodes={deleting ? [node] : null} onClose={() => setDeleting(false)}
				onDeleted={() => assert.fail("cancelled deletion")} />
			{visible && <GraphNodeDetails selected={{ node, sourceIds: ["chat1", "src_doc"], anchor: { x: 12, y: 34 } }}
				snapshot={{ sessions: { chat1: "Physics" }, fileSources: { src_doc: "notes.md" } }}
				containerRef={containerRef} onClose={() => setVisible(false)} onDelete={() => setDeleting(true)} />}
		</>;
	}
	await f.mount(<Harness />);
	const sheet = document.querySelector('[data-testid="graph-node-sheet"]')!;
	const modal = sheet.closest('[role="dialog"][aria-label="Node details"]')!;
	assert.equal(modal.getAttribute("aria-modal"), "true");
	assert.equal(document.activeElement, sheet.querySelector("h2"));
	assert.equal(sheet.querySelector("strong")?.textContent, "property");
	assert.match(sheet.textContent!, /notes\.md/);
	assert.equal(sheet.querySelectorAll("a").length, 1, "notes stay plain text");
	assert.equal(sheet.querySelector("a")?.getAttribute("href"), "/chat/chat1#message-msg1");
	await act(async () => sheet.querySelector<HTMLButtonElement>('[data-testid="card-node-delete"]')!.click());
	assert.ok(document.querySelector('[data-testid="delete-node-dialog"]'));
	assert.ok(modal.hasAttribute("inert"));
	await f.press(document, "Escape");
	assert.equal(document.querySelector('[data-testid="delete-node-dialog"]'), null);
	assert.equal(modal.getAttribute("aria-modal"), "true");
	await f.resize(false);
	assert.equal(document.querySelector('[role="dialog"]'), null);
	assert.equal(document.querySelector<HTMLElement>("main > div")?.style.visibility, "visible");
	assert.equal(document.querySelector('[data-testid="card-node-delete"]'), null);
	await f.resize(true);
	await f.press(document, "Escape");
	assert.equal(document.querySelector('[role="dialog"]'), null);
	assert.equal(document.querySelector("a"), null);
});
