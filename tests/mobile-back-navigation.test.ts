import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createInteractionLayers } from "../components/interaction-layers";
import { createMobileBackStack } from "../components/mobile-back-navigation";

function fixture() {
	const layers = createInteractionLayers();
	const stack = createMobileBackStack(layers);
	const events = new EventTarget();
	let frame: FrameRequestCallback | undefined;
	const entries: object[] = [{ router: "current session" }];
	const history = {
		get state() { return entries.at(-1); },
		pushState(data: object) { entries.push(data); },
		back() {
			entries.pop();
			events.dispatchEvent(Object.assign(new Event("popstate"), { state: history.state }));
		},
	};
	const window = Object.assign(events, {
		location: { href: "http://fixture/chat/example#message" }, history,
		requestAnimationFrame(callback: FrameRequestCallback) { frame = callback; return 1; },
		cancelAnimationFrame() { frame = undefined; },
	});
	const stop = stack.listen(window as unknown as Window);
	function flush() { const next = frame; frame = undefined; next?.(0); }
	return { layers, stack, events, history, entries, window, stop, flush };
}

test("Back dismisses only the topmost layer and preserves the session state underneath", () => {
	const f = fixture();
	const closed: string[] = [];
	const removeDrawer = f.stack.register(() => { closed.push("drawer"); removeDrawer(); }, true);
	f.flush();
	const removeMenu = f.layers.register({
		id: "menu", kind: "popup", rootRef: { current: null },
		onClose: () => { closed.push("menu"); removeMenu(); return "closed"; },
	});
	f.flush();
	assert.deepEqual(f.entries, [{ router: "current session" }, { router: "current session", lhMobileOverlay: true }]);
	f.history.back();
	f.flush();
	assert.deepEqual(closed, ["menu"]);
	assert.equal(f.entries.length, 2);
	f.history.back();
	f.flush();
	assert.deepEqual(closed, ["menu", "drawer"]);
	assert.equal(f.entries.length, 1);
	f.stop?.();
});

test("closing by touch removes the temporary entry without a second dismissal", () => {
	const f = fixture();
	const remove = f.stack.register(() => assert.fail("duplicate dismissal"), false);
	f.flush();
	remove();
	f.flush();
	f.flush();
	assert.equal(f.entries.length, 1);
	f.stop?.();
});

test("replacing More with Find in one tap keeps the existing Back entry", () => {
	const f = fixture();
	const closeMenu = f.layers.register({ id: "more", kind: "popup", rootRef: { current: null } });
	f.flush();
	const entry = f.history.state;
	closeMenu();
	let closed = false;
	const closeFind = f.stack.register(() => { closed = true; closeFind(); }, false);
	f.flush();
	assert.equal(f.history.state, entry);
	f.history.back();
	f.flush();
	assert.equal(closed, true);
	assert.equal(f.entries.length, 1);
	f.stop?.();
});

test("a blocked escape remains protected and an unrelated route is never swallowed", () => {
	const f = fixture();
	let attempts = 0;
	f.layers.register({ id: "busy", kind: "modal", rootRef: { current: null }, onClose() { attempts++; return "blocked"; } });
	f.flush();
	f.history.back();
	f.flush();
	assert.equal(attempts, 1);
	assert.equal(f.entries.length, 2);
	let navigated = false;
	f.events.addEventListener("popstate", () => { navigated = true; });
	f.window.location.href = "http://fixture/another-route";
	f.history.back();
	assert.equal(navigated, true);
	assert.equal(attempts, 1);
	f.stop?.();
});
