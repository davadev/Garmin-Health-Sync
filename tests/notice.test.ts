// Why it matters: a notice is the only word the plugin has with someone who is not looking at its settings. Each must
// say the point in a bold line, keep the detail readable, and keep its button working on a phone.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Notice, noticeText, Platform } from "../testUtils/mocks/obsidian";
import { notify } from "../src/notice";

const last = (): (typeof Notice.recorded)[number] => Notice.recorded.at(-1)!;
const part = (cls: string): string | null | undefined => last().fragment!.querySelector(`.${cls}`)?.textContent;

describe("notify", () => {
	it("shows the first line as the title and the rest as the detail, long enough to be read", () => {
		notify("Backfill done\n3 days\nfetched");
		expect(part("ghs-notice-title")).toBe("Backfill done");
		expect(part("ghs-notice-detail")).toBe("3 days\nfetched");
		expect(last().duration).toBe(8000);
		expect(last().button).toBeNull();
	});

	it("leaves the duration of a plain message to Obsidian, and keeps one that was asked for", () => {
		notify("Login successful!");
		expect(part("ghs-notice-detail")).toBe("");
		expect(last().duration).toBeUndefined();
		notify("Paused\nuntil you sign in", { duration: 0 });
		expect(last().duration).toBe(0);
	});

	it("shows a title that is a sentence without its full stop", () => {
		notify("Garmin sign-in expired.\nAuto-sync is paused.");
		expect(noticeText(last().fragment)).toBe("Garmin sign-in expired\nAuto-sync is paused.");
	});

	it("closes and runs the action when its button is pressed", () => {
		const run = vi.fn();
		notify("Expired", { action: { label: "Log in again", run } });
		expect(last().button!.textContent).toBe("Log in again");
		last().button!.click();
		expect(run).toHaveBeenCalledOnce();
		expect(last().hidden).toBe(true);
	});

	it("changes its text and keeps the button", () => {
		const notice = notify("Working", { action: { label: "Stop", run: () => undefined } });
		notice.setText("Working\n1 of 2");
		expect(noticeText(last().fragment)).toBe("Working\n1 of 2");
		notice.setText("Paused");
		expect(noticeText(last().fragment)).toBe("Paused");
		expect(last().fragment!.querySelector("button")).toBe(last().button);
		notice.hide();
		expect(last().hidden).toBe(true);
	});
});

// Obsidian 1.16 draws a notice natively on phones only when it is plain text with Obsidian's own buttons. One with our own
// elements stays in the page, where the note covered the left half of it while the side panel was open.
describe("on a phone", () => {
	beforeEach(() => {
		Platform.isPhone = true;
	});

	it("is plain text without elements of our own", () => {
		notify("Connect to Garmin first.\nSign in under settings.");
		expect(last()).toMatchObject({ fragment: null, message: "Connect to Garmin first\nSign in under settings.", duration: 8000, button: null });
		notify("Syncing");
		expect(last()).toMatchObject({ fragment: null, message: "Syncing" });
	});

	it("uses Obsidian's own button and changes its text in place", () => {
		const run = vi.fn();
		const notice = notify("Backfill\n1 of 3", { duration: 0, action: { label: "Stop", run } });
		notice.setText("Backfill\n2 of 3");
		expect(last()).toMatchObject({ fragment: null, message: "Backfill\n2 of 3", duration: 0, hidden: false });
		last().button!.click();
		expect(run).toHaveBeenCalledOnce();
		expect(last().hidden).toBe(true);
	});

	it("can be hidden", () => {
		notify("Syncing").hide();
		expect(last().hidden).toBe(true);
	});

	it("keeps a working button in an Obsidian that has no buttons of its own", () => {
		const proto = Notice.prototype as unknown as { addButton?: unknown };
		const original = proto.addButton;
		delete proto.addButton;
		try {
			const run = vi.fn();
			notify("Expired", { action: { label: "Log in again", run } });
			last().button!.click();
			expect(run).toHaveBeenCalledOnce();
		} finally {
			proto.addButton = original;
		}
	});
});

describe("the notices of the plugin", () => {
	it("all go through notify, so they look the same", () => {
		const src = join(import.meta.dirname, "..", "src");
		const files = (readdirSync(src, { recursive: true }) as string[]).filter((name) => name.endsWith(".ts"));
		expect(files.filter((name) => readFileSync(join(src, name), "utf8").includes("new Notice("))).toEqual(["notice.ts"]);
	});
});
