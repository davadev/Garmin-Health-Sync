import { Notice, Platform } from "obsidian";

/** A notice on screen whose text can change while work goes on. */
export interface ShownNotice {
	setText(text: string): void;
	hide(): void;
}

interface NoticeOptions {
	/** In milliseconds; 0 stays until it is closed. Without one, a notice with a detail line stays long enough to be read. */
	duration?: number;
	/** What the user can do about it. The notice closes when the button is pressed. */
	action?: { label: string; run: () => void };
}

/** Obsidian's own notice buttons (named in the 1.16 API notes, but missing from the published typings). */
interface ButtonNotice {
	addButton(label: string, run: () => void): unknown;
}
const hasButtons = (notice: object): notice is ButtonNotice => "addButton" in notice;

const DETAIL_DURATION_MS = 8000;

/** The first line of a notice text is its title, everything after it the detail. A title that is a sentence of its own ends in a full stop in
 *  the text; as a heading it is shown without. */
function split(text: string): [title: string, detail: string] {
	const end = text.indexOf("\n");
	return end < 0 ? [text, ""] : [text.slice(0, end).replace(/\.$/, ""), text.slice(end + 1)];
}

/** The same two parts as plain text. */
const plain = (text: string): string => split(text).filter((part) => part !== "").join("\n");

/**
 * Every notice of the plugin has this shape: a short title, a line that explains it when there is more to say, and a
 * button when there is something to do. The texts in `src/i18n` keep both parts in one string, with a line break
 * between them.
 *
 * On a phone it is plain text with Obsidian's own button. Obsidian 1.16 draws such a notice natively, above everything;
 * one with elements or classes of our own stays in the page, where the note covers it while a side panel is open, and
 * takes the notices of every other plugin with it.
 */
export function notify(text: string, { duration, action }: NoticeOptions = {}): ShownNotice {
	const [title, detail] = split(text);
	const time = duration ?? (detail ? DETAIL_DURATION_MS : undefined);
	if (Platform.isPhone && (!action || hasButtons(Notice.prototype))) {
		const notice = new Notice(plain(text), time);
		if (action && hasButtons(notice)) notice.addButton(action.label, action.run);
		return {
			setText: (next) => void notice.setMessage(plain(next)),
			hide: () => notice.hide(),
		};
	}
	const fragment = createFragment();
	const el = fragment.createDiv({ cls: "ghs-notice" });
	const titleEl = el.createDiv({ cls: "ghs-notice-title", text: title });
	// always there, so a later text can have a detail; empty it takes no room
	const detailEl = el.createDiv({ cls: "ghs-notice-detail", text: detail });
	const notice = new Notice(fragment, time);
	if (action) {
		el.createEl("button", { cls: "ghs-notice-action", text: action.label }).addEventListener("click", () => {
			notice.hide();
			action.run();
		});
	}
	return {
		setText: (next) => {
			const [nextTitle, nextDetail] = split(next);
			titleEl.textContent = nextTitle;
			detailEl.textContent = nextDetail;
		},
		hide: () => notice.hide(),
	};
}
