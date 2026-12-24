import { afterEach, beforeEach } from "vitest";

/** Within the calling `describe`, `activeDocument` is an empty document that is neither the note's nor the panel's: Obsidian 1.16
 *  gives the settings and, on phones, the side panels a document of their own. */
export function withOtherActiveDocument(): void {
	const g = globalThis as unknown as { activeDocument: Document };
	const original = g.activeDocument;
	beforeEach(() => {
		g.activeDocument = document.implementation.createHTMLDocument("");
	});
	afterEach(() => {
		g.activeDocument = original;
	});
}
