import Image from "@tiptap/extension-image"
import { Table, TableCell, TableHeader, TableRow, TableView } from "@tiptap/extension-table"
import type { Node as ProseMirrorNode } from "@tiptap/pm/model"
import { Extension } from "@tiptap/react"

/** Matches the backend's class for a table Word draws without borders. */
export const BORDERLESS_TABLE_CLASS = "pt-borderless"

/** One indent step, as Word's default tab stop. */
export const INDENT_STEP_PT = 36

function readPt(value: string | null | undefined): number {
	const parsed = Number.parseFloat(value ?? "")
	return Number.isFinite(parsed) ? parsed : 0
}

function styleAttribute(name: "textIndent" | "marginLeft", cssProperty: string) {
	return {
		default: null as string | null,
		parseHTML: (element: HTMLElement) => element.style[name as "textIndent" | "marginLeft"] || null,
		renderHTML: (attributes: Record<string, unknown>) =>
			attributes[name] ? { style: `${cssProperty}: ${attributes[name]}` } : {},
	}
}

/**
 * Word's paragraph indents: a first-line indent (`text-indent`) and a left indent
 * (`margin-left`), kept from the uploaded DOCX and adjustable from the toolbar.
 */
export const ParagraphIndent = Extension.create({
	name: "paragraphIndent",
	addGlobalAttributes() {
		return [
			{
				types: ["paragraph", "heading"],
				attributes: {
					textIndent: styleAttribute("textIndent", "text-indent"),
					marginLeft: styleAttribute("marginLeft", "margin-left"),
				},
			},
		]
	},
})

/** The left indent of the block the cursor is in, in points. */
export function currentMarginLeftPt(attributes: Record<string, unknown>): number {
	return readPt(attributes.marginLeft as string | null)
}

/** Shows a borderless table as borderless while editing; TipTap's view ignores node attributes. */
class BorderAwareTableView extends TableView {
	constructor(node: ProseMirrorNode, cellMinWidth: number) {
		super(node, cellMinWidth)
		this.applyBorders(node)
	}

	update(node: ProseMirrorNode) {
		const updated = super.update(node)
		if (updated) this.applyBorders(node)
		return updated
	}

	private applyBorders(node: ProseMirrorNode) {
		this.table.classList.toggle(BORDERLESS_TABLE_CLASS, Boolean(node.attrs.borderless))
	}
}

/** A table that remembers whether Word drew its borders. */
const BorderAwareTable = Table.extend({
	addAttributes() {
		return {
			...this.parent?.(),
			borderless: {
				default: false,
				parseHTML: element => element.classList.contains(BORDERLESS_TABLE_CLASS),
				renderHTML: attributes => (attributes.borderless ? { class: BORDERLESS_TABLE_CLASS } : {}),
			},
		}
	},
}).configure({ resizable: true, View: BorderAwareTableView })

export const personalTemplateTableExtensions = [BorderAwareTable, TableRow, TableHeader, TableCell]

/**
 * Images sit inline, so they follow their paragraph's alignment and can sit side by side
 * like logos in a letterhead; drag a corner to resize.
 */
export const PersonalTemplateImage = Image.configure({
	inline: true,
	allowBase64: true,
	resize: { enabled: true, alwaysPreserveAspectRatio: true, minWidth: 24, minHeight: 24 },
})
