import { FileView, type App, type TAbstractFile, type TFile } from "obsidian";

/**
 * What a daily note does with its properties block (the "Properties of daily notes" setting): nothing, fold it when
 * the note opens, or hide the rows the sync wrote (the side panel shows them) so only the user's own properties stay in view.
 *
 * Folding works like the plugin "Fold properties by default" (MIT, Tommy Bergeron), and hiding the properties the
 * panel shows is in the spirit of "Extended Properties" (MIT, electroluminescent); no code of either is used (see
 * NOTICE.md). Obsidian builds the properties block a moment after the note opens, so look for it a few times, then run Obsidian's own "Toggle fold
 * properties" command if the block is still open. Hiding marks the rows (`data-property-key`) with a class and
 * watches the block, because Obsidian rebuilds rows when a value changes, which a sync does.
 */
export type PropertiesMode = "off" | "fold" | "hide" | "foldHide";

const FOLD_COMMAND = "editor:toggle-fold-properties";
const FIRST_DELAY_MS = 300;
const RETRY_DELAY_MS = 100;
const MAX_ATTEMPTS = 17;
const HIDDEN_CLASS = "ghs-property-hidden";
const PREFIX = "ohs_";

/** The command registry is not part of the published typings. */
interface CommandHost {
	commands: { executeCommandById(id: string): boolean };
}

interface NotePropertiesOptions {
	mode: () => PropertiesMode;
	/** Whether the note is a daily note: nothing else is touched. */
	isDaily: (file: TFile) => boolean;
	/** The keys (without prefix) of the note that the sync wrote, which are hidden. */
	hidden: (file: TFile) => Set<string>;
}

export class NoteProperties {
	private timer: number | null = null;
	/** The note that was folded last, so a layout change does not fold again what the user opened on purpose. */
	private folded: string | null = null;
	private observer: MutationObserver | null = null;
	/** The note whose rows are hidden. */
	private hiding: TFile | null = null;
	private readonly hiddenRows = new Set<Element>();

	constructor(
		private readonly app: App,
		private readonly options: NotePropertiesOptions,
	) {}

	/** What the setting asks for: folding, hiding or both. */
	private parts(): { fold: boolean; hide: boolean } {
		const mode = this.options.mode();
		return { fold: mode === "fold" || mode === "foldHide", hide: mode === "hide" || mode === "foldHide" };
	}

	/** A note was opened (also when it is the one already handled: its properties block is new). */
	fileOpened(file: TFile | null): void {
		this.cancel();
		this.unhide();
		const { fold, hide } = this.parts();
		if (file && (fold || hide) && this.options.isDaily(file)) this.schedule(file, 0, fold);
	}

	/** Panes were moved or switched: handle the active note again. Hiding is repeated, folding is not for a note that was folded already, because the user may have opened it on purpose. */
	layoutChanged(): void {
		const file = this.app.workspace.getActiveFile();
		if (!file) return;
		const { fold, hide } = this.parts();
		if (hide) {
			this.cancel();
			this.unhide();
			if (this.options.isDaily(file)) this.schedule(file, 0, fold && file.path !== this.folded);
		} else if (fold) {
			if (file.path !== this.folded) this.fileOpened(file);
		} else {
			// switched off: nothing is watched and every row is shown again
			this.cancel();
			this.unhide();
		}
	}

	/** The setting (or what the panel shows) changed: start again with the note that is open. */
	modeChanged(): void {
		this.folded = null;
		this.layoutChanged();
	}

	/** A note was changed (a sync wrote it): its hidden rows are worked out again, as its keys may have changed. */
	noteChanged(file: TAbstractFile): void {
		if (!this.hiding || file !== this.hiding) return;
		const block = this.block(this.hiding);
		if (block) this.hide(block, this.hiding);
	}

	/** The properties block of a pane that shows this note: the active pane, else the one used last, else any. Looked up in the pane, not in
	 *  `activeDocument`: with the settings or, on a phone, the side panel open, Obsidian 1.16 has another document in focus. The pane used last
	 *  is not enough on its own: it is never one in a sidebar, so for a daily note there it is a pane with another note. */
	private block(file: TFile): Element | null {
		const { workspace } = this.app;
		const views = workspace.getLeavesOfType("markdown").map((leaf) => leaf.view).filter((view): view is FileView => view instanceof FileView && view.file === file);
		const recent = workspace.getMostRecentLeaf()?.view;
		const view = views.find((v) => v.containerEl.closest(".workspace-leaf.mod-active")) ?? views.find((v) => v === recent) ?? views[0];
		return view?.containerEl.querySelector(".metadata-container") ?? null;
	}

	cancel(): void {
		this.observer?.disconnect();
		this.observer = null;
		this.hiding = null;
		if (this.timer === null) return;
		window.clearTimeout(this.timer);
		this.timer = null;
	}

	/** Shows every row that was hidden. */
	private unhide(): void {
		for (const row of this.hiddenRows) row.removeClass(HIDDEN_CLASS);
		this.hiddenRows.clear();
	}

	private hide(block: Element, file: TFile): void {
		const keys = this.options.hidden(file);
		for (const row of Array.from(block.querySelectorAll(".metadata-property"))) {
			const key = (row.getAttribute("data-property-key") ?? "").replace(PREFIX, "");
			row.toggleClass(HIDDEN_CLASS, keys.has(key));
			if (keys.has(key)) this.hiddenRows.add(row);
		}
	}

	private schedule(file: TFile, attempt: number, fold: boolean): void {
		this.timer = window.setTimeout(() => {
			this.timer = null;
			if (this.app.workspace.getActiveFile() !== file) return;
			const block = this.block(file);
			if (block && this.parts().hide) {
				this.observer?.disconnect();
				this.hiding = file;
				this.hide(block, file);
				this.observer = new MutationObserver(() => this.hide(block, file));
				this.observer.observe(block, { childList: true, subtree: true });
			}
			if (block && !fold) return;
			// the fold command acts on the active pane, so it waits while something else has the focus
			if (!block?.closest(".workspace-leaf.mod-active")) {
				if (attempt < MAX_ATTEMPTS) this.schedule(file, attempt + 1, fold);
				return;
			}
			this.folded = file.path;
			if (!block.classList.contains("is-collapsed")) (this.app as unknown as CommandHost).commands.executeCommandById(FOLD_COMMAND);
		}, attempt === 0 ? FIRST_DELAY_MS : RETRY_DELAY_MS);
	}
}
