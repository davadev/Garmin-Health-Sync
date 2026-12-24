// Why it matters: a notice is the only word the plugin has with someone who is not looking at its settings. Each must
// say the point in a bold line, keep the detail readable, and keep its button working on a phone.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { Notice, noticeText } from "../testUtils/mocks/obsidian";
import { notify } from "../src/notice";

const last = (): (typeof Notice.recorded)[number] => Notice.recorded.at(-1)!;
const part = (cls: string): string | null | undefined => last().fragment.querySelector(`.${cls}`)?.textContent;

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

	it("runs the action with its button", () => {
		const run = vi.fn();
		notify("Expired", { action: { label: "Log in again", run } });
		expect(last().button!.textContent).toBe("Log in again");
		last().button!.click();
		expect(run).toHaveBeenCalledWith(last().button);
	});

	it("changes its text and keeps the button", () => {
		const notice = notify("Working", { action: { label: "Stop", run: () => undefined } });
		notice.setText("Working\n1 of 2");
		expect(noticeText(last().fragment)).toBe("Working\n1 of 2");
		notice.setText("Paused");
		expect(noticeText(last().fragment)).toBe("Paused");
		expect(last().fragment.querySelector("button")).toBe(last().button);
		notice.hide();
		expect(last().hidden).toBe(true);
	});
});

describe("the notices of the plugin", () => {
	it("all go through notify, so they look the same", () => {
		const src = join(import.meta.dirname, "..", "src");
		const files = (readdirSync(src, { recursive: true }) as string[]).filter((name) => name.endsWith(".ts"));
		expect(files.filter((name) => readFileSync(join(src, name), "utf8").includes("new Notice("))).toEqual(["notice.ts"]);
	});
});
