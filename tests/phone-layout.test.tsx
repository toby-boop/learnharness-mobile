import React, { act } from "react";
(globalThis as Record<string, unknown>).React = React;
import assert from "node:assert/strict";
import { test } from "node:test";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { Chat } from "../components/chat.tsx";
import { MarkdownTable } from "../components/md-blocks.tsx";
import { PhoneHomeSessions } from "../components/phone-home-sessions.tsx";
import { PHONE_TEXT_MAX, setPhoneTextSize } from "../lib/phone-text-size.ts";
import { renderTranscriptFlow } from "../components/transcript-flow.tsx";
import { codeWraps } from "../lib/code-wrap.ts";
import { MOBILE_QUERY } from "../lib/use-is-mobile.ts";
import type { LhMessage } from "../src/core/index.ts";
import { mountPluginChrome } from "./helpers/plugin-chrome.tsx";

const user: LhMessage = { role: "user", id: "ask", timestamp: 1, content: "Teach me slices." };
const quiz: LhMessage[] = [user, { ...fauxAssistantMessage([fauxToolCall("quiz", {
	type: "check", question: "What does append return?", explanation: "A slice.", correctAnswer: "a",
	options: [{ label: "A slice", value: "a" }, { label: "An array", value: "b" }],
}, { id: "quiz-1" })], { stopReason: "toolUse" }), id: "quiz" }];
const problem: LhMessage[] = [user, { ...fauxAssistantMessage([fauxToolCall("problem", {
	statement: "Remove one element.", modelSolution: "Copy first.",
}, { id: "problem-1" })], { stopReason: "toolUse" }), id: "problem" },
{ role: "toolResult", toolCallId: "problem-1", toolName: "problem", content: [{ type: "text", text: "Posed." }], isError: false, timestamp: 3, id: "posed" } as LhMessage];

async function mount(children: React.ReactNode, { mobile = true, width = 0, chats = [] as unknown[], messages = [] as LhMessage[] } = {}) {
	const stored = new Map<string, string>();
	const f = await mountPluginChrome({ activate() {} }, children, {
		pathname: "/chat/one",
		prepareDom(dom) {
			const previous: { object: object; key: string; descriptor?: PropertyDescriptor }[] = [];
			const define = (object: object, key: string, value: unknown) => {
				previous.push({ object, key, descriptor: Object.getOwnPropertyDescriptor(object, key) });
				Object.defineProperty(object, key, { configurable: true, value });
			};
			define(globalThis, "ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
			define(dom.window, "matchMedia", (query: string) => ({ matches: mobile && query === MOBILE_QUERY, addEventListener() {}, removeEventListener() {} }));
			define(dom.window, "location", new URL("http://fixture/chat/one"));
			define(dom.window, "localStorage", { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value), removeItem: (key: string) => stored.delete(key) });
			define(dom.window.HTMLElement.prototype, "getAnimations", () => []);
			define(dom.window.HTMLElement.prototype, "offsetWidth", width);
			define(dom.window.HTMLElement.prototype, "scrollTo", () => {});
			define(dom.window.HTMLInputElement.prototype, "select", () => {});
			define(dom.window.HTMLElement.prototype, "animate", () => ({ cancel() {}, finished: Promise.resolve() }));
			return () => {
				for (const { object, key, descriptor } of previous.reverse()) {
					if (descriptor) {
						Object.defineProperty(object, key, descriptor);
					} else {
						Reflect.deleteProperty(object, key);
					}
				}
			};
		},
		fetch: async input => {
			const url = String(input);
			if (url === "/api/chats") {
				return Response.json({ chats });
			}
			if (url === "/api/chats/one") {
				return Response.json({ id: "one", messages });
			}
			if (url === "/api/models") {
				return Response.json({ providers: [], models: [], slots: {} });
			}
			if (url.startsWith("/api/jobs")) {
				return Response.json({ jobs: [], turnInFlight: false });
			}
			if (url.endsWith("/side-chats")) {
				return Response.json({ threads: [], answering: {} });
			}
			if (url === "/api/graph") {
				return Response.json({ propositions: [], chains: [], sessions: [] });
			}
			return Response.json({});
		},
	});
	const find = (selector: string) => document.querySelector<HTMLElement>(selector);
	return { ...f, stored, find, async tap(selector: string) {
		const node = find(selector);
		assert.ok(node, selector);
		await f.click(node);
	} };
}
const chat = (messages: LhMessage[], kind?: "practice") => <Chat chatId="one" title="Slices" kind={kind} initialMessages={messages} initialConfigured />;
const OPEN = '[data-testid="phone-lesson-bar"] [data-attachment-composer] button';

for (const { name, messages, kind, label, back } of [
	{ name: "question", messages: quiz, kind: undefined, label: "Check", back: "Lesson" },
	{ name: "problem", messages: problem, kind: "practice" as const, label: "Problem", back: "Session" },
]) test(`a phone ${name} waits as a button, covers the lesson when tapped, and hands it back`, async () => {
	const f = await mount(chat(messages, kind), { messages });
	const title = () => f.find("[data-plugin-chrome-title]")?.textContent;
	try {
		assert.equal(f.find("[data-dock-screen]"), null, "never opens by itself");
		assert.equal(title(), "Slices");
		assert.equal(f.find('[data-testid="phone-back"]')?.textContent, "Home");
		await f.tap(OPEN);
		assert.ok(f.find("[data-dock-screen]"));
		assert.equal(title(), label);
		assert.equal(f.find('[data-testid="phone-back"]')?.textContent, back);
		assert.equal(f.find('[data-testid="phone-lesson-bar"]'), null);
		await f.tap('[data-testid="phone-back"]');
		assert.equal(f.find("[data-dock-screen]"), null);
		assert.equal(title(), "Slices");
		assert.ok(f.find(OPEN));
	} finally { await f.close(); }
});

test("tools that show the lesson uncover it first", async () => {
	const f = await mount(chat(quiz), { messages: quiz });
	try {
		for (const tool of ["find", "read"]) {
			await f.tap(OPEN);
			assert.ok(f.find("[data-dock-screen]"));
			await f.tap('[data-testid="mobile-actions"]');
			await f.tap(`[data-testid="mobile-action-${tool}"]`);
			assert.equal(f.find("[data-dock-screen]"), null, tool);
		}
	} finally { await f.close(); }
});

test("Usage in the session tools opens the full session stats", async () => {
	const f = await mount(chat(quiz), { messages: quiz });
	try {
		await f.tap('[data-testid="mobile-actions"]');
		await f.tap('[data-testid="mobile-action-usage"]');
		assert.ok(f.find('[data-testid="stats-detail"]'));
	} finally { await f.close(); }
});

for (const width of [900, 1152]) test(`a ${width}px pane ${width < 960 ? "keeps the open question below" : "opens the question beside"} the lesson`, async () => {
	const f = await mount(chat(quiz), { mobile: false, width, messages: quiz });
	try {
		assert.ok(f.find('[data-testid="question-dock"]'));
		assert.equal(!!f.find("[data-dock-split]"), width >= 960);
	} finally { await f.close(); }
});

test("a problem beside the transcript folds the statement it repeats", async () => {
	const f = await mount(chat(problem, "practice"), { mobile: false, width: 1152, messages: problem });
	try {
		assert.ok(f.find("[data-dock-split]"));
		assert.equal(f.find("[data-practice-statement]"), null);
		await f.tap('[data-testid="practice-statement-beside"]');
		assert.match(f.find("[data-practice-statement]")?.textContent ?? "", /Remove one element/);
	} finally { await f.close(); }
});

for (const mobile of [false, true]) test(`finished steps ${mobile ? "stay listed on a phone" : "fold into one line on a wide screen"}`, async () => {
	const step = (key: string) => ({ key, kind: "work" as const, node: <p data-step={key}>{key}</p> });
	const f = await mount(<div>{renderTranscriptFlow([
		{ key: "a", entries: [step("one"), step("two")] },
		{ key: "b", entries: [step("three"), { key: "text", kind: "prose", node: <p>Lesson</p> }] },
		{ key: "c", entries: [step("four"), step("five")] },
	])}</div>, { mobile });
	const shown = () => [...document.querySelectorAll("[data-step]")].filter(row => !row.closest("[hidden]")).map(row => row.getAttribute("data-step"));
	try {
		const all = ["one", "two", "three", "four", "five"];
		assert.deepEqual(shown(), mobile ? all : ["four", "five"], "a run still at the end stays open");
		assert.equal(document.querySelectorAll('[data-testid="transcript-steps"]').length, mobile ? 0 : 1);
		if (!mobile) {
			assert.match(f.find('[data-testid="transcript-steps"]')?.textContent ?? "", /3 steps/);
			await f.tap('[data-testid="transcript-steps"]');
			assert.deepEqual(shown(), all);
		}
	} finally { await f.close(); }
});

test("the wide layout keeps its question card and session chips", async () => {
	const f = await mount(chat(quiz), { mobile: false, messages: quiz });
	try {
		assert.equal(f.find('[data-testid="phone-lesson-bar"]'), null);
		assert.equal(f.find('[data-testid="phone-back"]'), null);
		assert.ok(f.find('[data-testid="question-dock"]'));
		assert.ok(f.find('[data-testid="session-structure-chip"]'));
	} finally { await f.close(); }
});

test("the phone text size is changed from the session tools, kept on the device and bounded", async () => {
	const f = await mount(chat([user]), { messages: [user] });
	try {
		await f.tap('[data-testid="mobile-actions"]');
		const before = Number(f.find('[data-testid="phone-text-size"]')!.textContent);
		await f.tap('[aria-label="Larger text"]');
		assert.equal(f.find('[data-testid="phone-text-size"]')!.textContent, String(before + 1));
		assert.equal(f.stored.get("lh:phone-text-size"), String(before + 1));
		await act(async () => setPhoneTextSize(999));
		assert.equal(f.find('[data-testid="phone-text-size"]')!.textContent, String(PHONE_TEXT_MAX));
		assert.equal(f.find('[aria-label="Larger text"]')!.hasAttribute("disabled"), true);
		await act(async () => setPhoneTextSize(before));
	} finally { await f.close(); }
});

test("table cells carry their column name only when the stacked row needs it", async () => {
	const table = (columns: string[]) => <MarkdownTable><thead><tr>{columns.map(name => <th key={name}>{name}</th>)}</tr></thead>
		<tbody><tr>{columns.map(name => <td key={name}>{name} value</td>)}</tr></tbody></MarkdownTable>;
	const f = await mount(table(["Case", "Effect", "Result"]));
	const labels = () => [...document.querySelectorAll("td")].map(cell => cell.getAttribute("data-lh-column"));
	try {
		assert.deepEqual(labels(), [null, "Effect", "Result"]);
		await f.render(table(["Case", "Effect"]));
		assert.deepEqual(labels(), [null, null]);
		await f.render(<MarkdownTable><thead><tr><th>n</th><th><span className="katex" data-tex={"\\frac{a}{b}"}>ba</span></th><th>x</th></tr></thead>
			<tbody><tr><td>1</td><td>2</td><td>3</td></tr></tbody></MarkdownTable>);
		assert.deepEqual(labels(), [null, "\\frac{a}{b}", "x"]);
	} finally { await f.close(); }
});

test("code wraps on a phone unless its layout carries meaning", () => {
	assert.equal(codeWraps("result := append(nums[:1], nums[2:]...) // [1 3 4]", "go"), true);
	assert.equal(codeWraps("x := 1      // one\nlonger := 2 // two", "go"), true, "aligned comments in code may wrap");
	assert.equal(codeWraps("// ── setup ──\nrun()", "js"), true, "one ruled comment is not a drawing");
	assert.equal(codeWraps("expected Result<(), String>, found String", ""), true);
	assert.equal(codeWraps("// ┌───┐\n// └───┘", "go"), false);
	assert.equal(codeWraps("framework/      ports\ndocs/           guides", "text"), false);
	assert.equal(codeWraps("service\n   ^\nclient", ""), false);
});

test("the phone home leads with the newest session that waits for an answer", async () => {
	const at = "2026-12-01T00:00:00Z";
	const f = await mount(<PhoneHomeSessions />, { chats: [
		{ id: "busy", title: "Still answering", updatedAt: at, pendingQuestion: true, busy: true },
		{ id: "go", title: "Go slices", updatedAt: at, pendingQuestion: true, pendingPrompt: "What does this print?" },
		{ id: "rust", title: "Rust", updatedAt: at },
	] });
	try {
		await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });
		const waiting = f.find('section[aria-label="Waiting for your answer"]');
		assert.match(waiting!.textContent!, /Go slices.*What does this print\?.*Continue/);
		assert.deepEqual([...document.querySelectorAll("li")].map(row => /Still answering|Rust|Go slices/.exec(row.textContent!)?.[0]), ["Still answering", "Rust"]);
	} finally { await f.close(); }
});
