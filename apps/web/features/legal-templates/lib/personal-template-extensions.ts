import Image from "@tiptap/extension-image"
import { Table, TableCell, TableHeader, TableRow, TableView } from "@tiptap/extension-table"
import type { Node as ProseMirrorNode } from "@tiptap/pm/model"
import { Extension, ResizableNodeView } from "@tiptap/react"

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

// ── Images ─────────────────────────────────────────────────────────────────────

/**
 * Where an image sits, as Word's "Wrap Text" options:
 * - inline: a character in the line, following the paragraph's alignment (logos side by side)
 * - left / right: floated, with text wrapping around it
 * - behind / front: free-floating at an offset from its paragraph, under or over the text
 */
export type ImagePlacement = "inline" | "left" | "right" | "behind" | "front"

export const IMAGE_PLACEMENTS: Array<{ value: ImagePlacement; label: string }> = [
	{ value: "inline", label: "In line with text" },
	{ value: "left", label: "Wrap text, image left" },
	{ value: "right", label: "Wrap text, image right" },
	{ value: "behind", label: "Behind text" },
	{ value: "front", label: "In front of text" },
]

type PlacementAttributes = { placement: ImagePlacement; offsetX: number; offsetY: number }

/** The CSS for a placement; the same rules style the editor and the saved document. */
export function imagePlacementStyle({
	placement,
	offsetX,
	offsetY,
}: PlacementAttributes): Record<string, string> {
	switch (placement) {
		case "left":
			return { float: "left", margin: "0px 12px 6px 0px" }
		case "right":
			return { float: "right", margin: "0px 0px 6px 12px" }
		case "behind":
		case "front":
			return {
				position: "absolute",
				left: `${Math.round(offsetX)}px`,
				top: `${Math.round(offsetY)}px`,
				zIndex: placement === "behind" ? "-1" : "2",
			}
		default:
			return {}
	}
}

function toCssText(style: Record<string, string>): string {
	return Object.entries(style)
		.map(([key, value]) => `${key.replace(/[A-Z]/g, char => `-${char.toLowerCase()}`)}: ${value}`)
		.join("; ")
}

function parsePlacement(element: HTMLElement): ImagePlacement {
	const { float, position, zIndex } = element.style
	if (position === "absolute") return zIndex === "-1" ? "behind" : "front"
	if (float === "left" || float === "right") return float
	return "inline"
}

function isFloating(placement: ImagePlacement) {
	return placement === "behind" || placement === "front"
}

/** The page-level handler Alt+click uses to reach an image that sits behind text. */
type SelectableContainer = HTMLElement & { selectPersonalTemplateImage?: () => void }

/** Whether a letter of text is drawn at this point, not just the empty part of a line. */
function isOverText(x: number, y: number): boolean {
	const position = document.caretPositionFromPoint?.(x, y)
	// Older Chromium and Safari only have the non-standard caretRangeFromPoint.
	const legacy = position ? null : document.caretRangeFromPoint?.(x, y)
	const node = position?.offsetNode ?? legacy?.startContainer
	const caretOffset = position?.offset ?? legacy?.startOffset ?? 0
	if (!node || node.nodeType !== Node.TEXT_NODE) return false
	const length = node.textContent?.length ?? 0
	// The caret can land on either side of the letter under the pointer; check both.
	for (const offset of [caretOffset - 1, caretOffset]) {
		if (offset < 0 || offset >= length) continue
		const range = document.createRange()
		range.setStart(node, offset)
		range.setEnd(node, offset + 1)
		const rect = range.getBoundingClientRect()
		if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return true
	}
	return false
}

/**
 * Reaches an image that sits behind text, which the text layer would otherwise catch every
 * click for. A click on the image selects it unless it lands on a letter (which still places
 * the cursor there); Alt+click selects the image even then, as Word's "Select Objects".
 */
export function selectImageBehindText(event: MouseEvent): boolean {
	if (event.button !== 0) return false
	const hit = document
		.elementsFromPoint(event.clientX, event.clientY)
		.find(element => (element as SelectableContainer).selectPersonalTemplateImage) as
		| SelectableContainer
		| undefined
	if (!hit || hit.dataset.placement !== "behind") return false
	if (!event.altKey && isOverText(event.clientX, event.clientY)) return false
	event.preventDefault()
	hit.selectPersonalTemplateImage?.()
	return true
}

/**
 * An image that can be resized from its corners, wrapped like Word ("In line", "Square",
 * "Behind text", "In front of text"), and dragged to a new spot when free-floating.
 */
export const PersonalTemplateImage = Image.extend({
	addAttributes() {
		return {
			...this.parent?.(),
			placement: {
				default: "inline" as ImagePlacement,
				parseHTML: element => parsePlacement(element),
				renderHTML: attributes => {
					const style = imagePlacementStyle(attributes as PlacementAttributes)
					return Object.keys(style).length ? { style: toCssText(style) } : {}
				},
			},
			offsetX: {
				default: 0,
				parseHTML: element => Number.parseFloat(element.style.left) || 0,
				renderHTML: () => ({}),
			},
			offsetY: {
				default: 0,
				parseHTML: element => Number.parseFloat(element.style.top) || 0,
				renderHTML: () => ({}),
			},
		}
	},

	addNodeView() {
		const { minWidth, minHeight } = { minWidth: 24, minHeight: 24 }
		return ({ node: initialNode, getPos, editor }) => {
			let node = initialNode
			const image = document.createElement("img")
			image.src = node.attrs.src
			if (node.attrs.alt) image.alt = node.attrs.alt
			image.draggable = false

			const applySize = () => {
				image.style.width = node.attrs.width ? `${node.attrs.width}px` : ""
				image.style.height = node.attrs.height ? `${node.attrs.height}px` : ""
			}

			const select = () => {
				const pos = getPos()
				if (pos !== undefined) editor.chain().focus().setNodeSelection(pos).run()
			}

			const view = new ResizableNodeView({
				element: image,
				editor,
				node,
				getPos,
				onResize: (width, height) => {
					image.style.width = `${width}px`
					image.style.height = `${height}px`
				},
				onCommit: (width, height) => {
					const pos = getPos()
					if (pos === undefined) return
					editor.chain().setNodeSelection(pos).updateAttributes(this.name, { width, height }).run()
				},
				onUpdate: updatedNode => {
					if (updatedNode.type !== node.type) return false
					node = updatedNode
					if (image.getAttribute("src") !== node.attrs.src) image.src = node.attrs.src
					applySize()
					applyPlacement()
					return true
				},
				options: {
					directions: ["top-left", "top-right", "bottom-left", "bottom-right"],
					min: { width: minWidth, height: minHeight },
					preserveAspectRatio: true,
				},
			})

			const container = view.dom as SelectableContainer
			container.selectPersonalTemplateImage = select

			function applyPlacement() {
				const placement = node.attrs.placement as ImagePlacement
				container.style.removeProperty("float")
				container.style.removeProperty("margin")
				container.style.removeProperty("position")
				container.style.removeProperty("left")
				container.style.removeProperty("top")
				container.style.removeProperty("z-index")
				Object.assign(container.style, imagePlacementStyle(node.attrs as PlacementAttributes))
				// TipTap's resize wrapper is a block-level flex box; inline images sit in the line.
				container.style.display = "inline-flex"
				container.style.verticalAlign = "bottom"
				container.dataset.placement = placement
				container.style.cursor = isFloating(placement) ? "move" : ""
			}

			// ProseMirror makes the wrapper natively draggable (to move a node through the text);
			// for a free-floating image that would hijack the pointer drag below.
			container.addEventListener("dragstart", event => {
				if (isFloating(node.attrs.placement as ImagePlacement)) event.preventDefault()
			})
			image.addEventListener("mousedown", event => {
				if (isFloating(node.attrs.placement as ImagePlacement)) event.preventDefault()
			})

			// Drag a free-floating image to move it; flowing images move with the text instead.
			image.addEventListener("pointerdown", event => {
				const placement = node.attrs.placement as ImagePlacement
				if (!isFloating(placement) || event.button !== 0 || !editor.isEditable) return
				event.preventDefault()
				event.stopPropagation()
				select()
				const startX = event.clientX
				const startY = event.clientY
				const fromX = node.attrs.offsetX as number
				const fromY = node.attrs.offsetY as number
				let moved = false
				image.setPointerCapture(event.pointerId)

				const onMove = (move: PointerEvent) => {
					moved = true
					container.style.left = `${Math.round(fromX + move.clientX - startX)}px`
					container.style.top = `${Math.round(fromY + move.clientY - startY)}px`
				}
				const onUp = (up: PointerEvent) => {
					image.removeEventListener("pointermove", onMove)
					image.removeEventListener("pointerup", onUp)
					image.removeEventListener("pointercancel", onUp)
					image.releasePointerCapture(up.pointerId)
					if (!moved) return
					const pos = getPos()
					if (pos === undefined) return
					editor
						.chain()
						.setNodeSelection(pos)
						.updateAttributes(this.name, {
							offsetX: Math.round(fromX + up.clientX - startX),
							offsetY: Math.round(fromY + up.clientY - startY),
						})
						.setNodeSelection(pos)
						.run()
				}
				image.addEventListener("pointermove", onMove)
				image.addEventListener("pointerup", onUp)
				image.addEventListener("pointercancel", onUp)
			})

			// The resize view hides the image until it loads; keep that behaviour.
			container.style.visibility = "hidden"
			const reveal = () => {
				container.style.visibility = ""
			}
			image.addEventListener("load", reveal)
			image.addEventListener("error", reveal)

			applySize()
			applyPlacement()
			return view
		}
	},
}).configure({
	inline: true,
	allowBase64: true,
	resize: { enabled: true, alwaysPreserveAspectRatio: true, minWidth: 24, minHeight: 24 },
})
