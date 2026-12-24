import { Notice } from "obsidian";

/** A notice on screen whose text can change while work goes on. */
export interface ShownNotice {
	setText(text: string): void;
	hide(): void;
}

interface NoticeOptions {
	/** In milliseconds; 0 stays until it is closed. Without one, a notice with a detail line stays long enough to be read. */
	duration?: number;
	/** What the user can do about it. The handler gets the button, to show progress on it. */
	action?: { label: string; run: (button: HTMLButtonElement) => void };
}

const DETAIL_DURATION_MS = 8000;

/** The first line of a notice text is its title, everything after it the detail. A title that is a sentence of its own ends in a full stop in
 *  the text; as a heading it is shown without. */
function split(text: string): [title: string, detail: string] {
	const end = text.indexOf("\n");
	return end < 0 ? [text, ""] : [text.slice(0, end).replace(/\.$/, ""), text.slice(end + 1)];
}

/**
 * Every notice of the plugin has this shape: a short bold title, a smaller line that explains it when there is more to
 * say, and a button when there is something to do. The texts in `src/i18n` keep both parts in one string, with a line
 * break between them.
 */
export function notify(text: string, { duration, action }: NoticeOptions = {}): ShownNotice {
	const [title, detail] = split(text);
	const fragment = createFragment();
	const el = fragment.createDiv({ cls: "ghs-notice" });
	const titleEl = el.createDiv({ cls: "ghs-notice-title", text: title });
	// always there, so a later text can have a detail; empty it takes no room
	const detailEl = el.createDiv({ cls: "ghs-notice-detail", text: detail });
	if (action) {
		const button = el.createEl("button", { cls: "ghs-notice-action", text: action.label });
		button.addEventListener("click", () => action.run(button));
	}
	const notice = new Notice(fragment, duration ?? (detail ? DETAIL_DURATION_MS : undefined));
	return {
		setText: (next) => {
			const [nextTitle, nextDetail] = split(next);
			titleEl.textContent = nextTitle;
			detailEl.textContent = nextDetail;
		},
		hide: () => notice.hide(),
	};
}
