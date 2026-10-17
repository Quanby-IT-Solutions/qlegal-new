import mammoth from "mammoth"
import PizZip from "pizzip"
import sanitizeHtml from "sanitize-html"

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

const ALIGNMENTS = [/^left$/, /^right$/, /^center$/, /^justify$/]
const LENGTH = [/^\d+(\.\d+)?(px|%)$/]
const INDENT = [/^-?\d+(\.\d+)?pt$/]

/** Marks a table Word draws without borders, e.g. a signature block laid out in a grid. */
export const BORDERLESS_TABLE_CLASS = "pt-borderless"

/**
 * What a personal template's HTML may contain: exactly what the web editor can produce.
 *
 * Everything a document is saved with passes through here, on upload and on every save, so
 * the stored HTML can be rendered without trusting the browser that sent it.
 */
const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
	allowedTags: [
		"p",
		"br",
		"h1",
		"h2",
		"h3",
		"h4",
		"strong",
		"b",
		"em",
		"i",
		"u",
		"s",
		"ul",
		"ol",
		"li",
		"blockquote",
		"hr",
		"table",
		"thead",
		"tbody",
		"tr",
		"th",
		"td",
		"colgroup",
		"col",
		"img",
		"a",
	],
	allowedAttributes: {
		a: ["href", "target", "rel"],
		img: ["src", "alt", "width", "height", "style"],
		table: ["class"],
		th: ["colspan", "rowspan", "colwidth", "style"],
		td: ["colspan", "rowspan", "colwidth", "style"],
		col: ["style"],
		p: ["style"],
		h1: ["style"],
		h2: ["style"],
		h3: ["style"],
		h4: ["style"],
	},
	allowedClasses: { table: [BORDERLESS_TABLE_CLASS] },
	allowedStyles: {
		"*": { "text-align": ALIGNMENTS, "text-indent": INDENT, "margin-left": INDENT },
		"col": { "width": LENGTH, "min-width": LENGTH },
		// Word-style image placement: in line, wrapped left/right, or behind/in front of text.
		"img": {
			"float": [/^left$/, /^right$/],
			"margin": [/^\d+px \d+px \d+px \d+px$/],
			"position": [/^absolute$/],
			"left": [/^-?\d+px$/],
			"top": [/^-?\d+px$/],
			"z-index": [/^-1$/, /^2$/],
		},
	},
	allowedSchemes: ["http", "https", "mailto"],
	allowedSchemesByTag: { img: ["data", "https"] },
	allowProtocolRelative: false,
	transformTags: {
		a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer", target: "_blank" }),
	},
}

export function sanitizePersonalTemplateHtml(html: string): string {
	return sanitizeHtml(html, SANITIZE_OPTIONS).trim()
}

export function isDocxUpload({ mime, fileName }: { mime: string; fileName: string }): boolean {
	return mime === DOCX_MIME || fileName.toLowerCase().endsWith(".docx")
}

/** Whether a document has anything a reader would see, not just empty paragraphs. */
export function hasVisibleContent(html: string): boolean {
	if (/<(img|table|hr)\b/i.test(html)) return true
	const text = sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
	return text.replace(/\s|&nbsp;/g, "").length > 0
}

// ── DOCX → HTML ────────────────────────────────────────────────────────────────

/*
 * mammoth converts a DOCX's structure but drops its layout: paragraph alignment, indents,
 * which tables have borders, and image sizes. This converter keeps those:
 *
 * - Paragraph alignment and indents are read from mammoth's document model and passed
 *   through as classes (`pt-al-center`, `pt-fl-720`), which `layoutClassesToStyles` turns
 *   into inline styles the editor understands.
 * - Table borders and image sizes are not in mammoth's model, so they are read from
 *   `word/document.xml` in document order and matched to mammoth's tables and images by
 *   position.
 */

type ParagraphLayout = {
	tag: "p" | "h1" | "h2" | "h3" | "h4"
	alignment: string | null
	firstLine: number | null
	hanging: number | null
	start: number | null
}

/** A loose view of mammoth's document model: only the fields this converter touches. */
type MammothElement = {
	type: string
	children?: MammothElement[]
	styleName?: string | null
	styleId?: string | null
	alignment?: string | null
	numbering?: unknown
	indent?: { start?: string | null; firstLine?: string | null; hanging?: string | null }
	isHeader?: boolean
}

const TWIPS_PER_PT = 20
const EMU_PER_PX = 9525

function twips(value: string | null | undefined): number | null {
	if (!value) return null
	const parsed = Number.parseInt(value, 10)
	return Number.isFinite(parsed) && parsed !== 0 ? parsed : null
}

function headingTag(styleName: string | null | undefined): ParagraphLayout["tag"] {
	if (!styleName) return "p"
	if (/^title$/i.test(styleName)) return "h1"
	const level = /^heading\s*(\d)$/i.exec(styleName)?.[1]
	if (!level) return "p"
	return `h${Math.min(Number(level), 4)}` as ParagraphLayout["tag"]
}

function layoutKey(layout: ParagraphLayout): string {
	return [layout.tag, layout.alignment, layout.firstLine, layout.hanging, layout.start].join("|")
}

function layoutClasses(layout: ParagraphLayout): string[] {
	const classes: string[] = []
	if (layout.alignment) classes.push(`pt-al-${layout.alignment}`)
	if (layout.firstLine) classes.push(`pt-fl-${layout.firstLine}`)
	if (layout.hanging) classes.push(`pt-hg-${layout.hanging}`)
	if (layout.start) classes.push(`pt-ml-${layout.start}`)
	return classes
}

function walk(element: MammothElement, visit: (element: MammothElement) => void) {
	visit(element)
	for (const child of element.children ?? []) walk(child, visit)
}

/** Border flags for every `<w:tbl>` and pixel sizes for every drawing, in document order. */
function readDocumentXmlLayout(buffer: Buffer): {
	tableBorders: boolean[]
	imageSizes: Array<{ width: number; height: number }>
} {
	let xml = ""
	try {
		xml = new PizZip(buffer).file("word/document.xml")?.asText() ?? ""
	} catch {
		return { tableBorders: [], imageSizes: [] }
	}

	const tableBorders: boolean[] = []
	const tableStart = /<w:tbl>/g
	for (let match = tableStart.exec(xml); match; match = tableStart.exec(xml)) {
		const tblPr = /^<w:tbl>\s*<w:tblPr>([\s\S]*?)<\/w:tblPr>/.exec(xml.slice(match.index))?.[1]
		tableBorders.push(tableHasBorders(tblPr ?? ""))
	}

	const imageSizes: Array<{ width: number; height: number }> = []
	const extent = /<wp:extent\s+cx="(\d+)"\s+cy="(\d+)"/g
	for (let match = extent.exec(xml); match; match = extent.exec(xml)) {
		imageSizes.push({
			width: Math.round(Number(match[1]) / EMU_PER_PX),
			height: Math.round(Number(match[2]) / EMU_PER_PX),
		})
	}
	return { tableBorders, imageSizes }
}

/**
 * Word's default table style draws no borders; "Table Grid" and explicit borders do.
 * Explicit `<w:tblBorders>` wins over the style.
 */
function tableHasBorders(tblPr: string): boolean {
	const borders = /<w:tblBorders>([\s\S]*?)<\/w:tblBorders>/.exec(tblPr)?.[1]
	if (borders !== undefined) {
		const values = [...borders.matchAll(/w:val="([^"]+)"/g)].map(match => match[1])
		return values.some(value => value !== "nil" && value !== "none")
	}
	const style = /<w:tblStyle\s+w:val="([^"]+)"/.exec(tblPr)?.[1] ?? ""
	return /grid|table\s*\d|light|medium|dark/i.test(style)
}

/** `pt-al-center pt-fl-720` → `text-align: center; text-indent: 36pt` */
function layoutClassesToStyles(html: string): string {
	return html.replace(
		/<(p|h[1-4])\s+class="([^"]*)"/g,
		(_whole, tag: string, classList: string) => {
			const styles: string[] = []
			let firstLine = 0
			let hanging = 0
			let start = 0
			for (const name of classList.split(/\s+/)) {
				const [, kind, value] = /^pt-(al|fl|hg|ml)-(.+)$/.exec(name) ?? []
				if (kind === "al") {
					const alignment =
						({ both: "justify", distribute: "justify", start: "left", end: "right" } as const)[
							value as "both"
						] ?? value
					if (["left", "right", "center", "justify"].includes(alignment)) {
						styles.push(`text-align: ${alignment}`)
					}
				}
				if (kind === "fl") firstLine = Number(value)
				if (kind === "hg") hanging = Number(value)
				if (kind === "ml") start = Number(value)
			}
			const indent = firstLine - hanging
			if (indent) styles.push(`text-indent: ${indent / TWIPS_PER_PT}pt`)
			if (start) styles.push(`margin-left: ${start / TWIPS_PER_PT}pt`)
			return styles.length ? `<${tag} style="${styles.join("; ")}"` : `<${tag}`
		}
	)
}

/**
 * DOCX → editable HTML. Keeps headings, bold/italic/underline, alignment, indents, blank
 * lines, lists, tables (with or without borders) and images at their Word size. Fonts, exact
 * line spacing, page headers/footers and floating positions do not carry over.
 */
export async function convertDocxToPersonalTemplateHtml(buffer: Buffer): Promise<string> {
	const { tableBorders, imageSizes } = readDocumentXmlLayout(buffer)

	// Pass 1: collect each distinct paragraph layout so pass 2 can map it to classes.
	const layouts = new Map<string, ParagraphLayout>()
	let imageCount = 0
	const describe = (element: MammothElement) => {
		walk(element, node => {
			if (node.type !== "paragraph" || node.numbering) return
			const layout: ParagraphLayout = {
				tag: headingTag(node.styleName ?? node.styleId),
				alignment: node.alignment ?? null,
				firstLine: twips(node.indent?.firstLine),
				hanging: twips(node.indent?.hanging),
				start: twips(node.indent?.start),
			}
			const key = layoutKey(layout)
			layouts.set(key, layout)
			node.styleName = `__pt_${key}`
		})
		return element
	}
	await mammoth.convertToHtml(
		{ buffer },
		{
			transformDocument: describe,
			convertImage: mammoth.images.imgElement(async () => {
				imageCount += 1
				return { src: "" }
			}),
		}
	)

	const styleMap = [
		"u => u",
		...[...layouts].map(([key, layout]) => {
			const classes = layoutClasses(layout)
			const target = [layout.tag, ...classes].join(".")
			return `p[style-name='__pt_${key}'] => ${target}:fresh`
		}),
		`table[style-name='__pt_borderless'] => table.${BORDERLESS_TABLE_CLASS}:fresh`,
	]

	// Image sizes are matched by position; skip them if the counts disagree.
	const sizes = imageSizes.length === imageCount ? imageSizes : []
	let imageIndex = 0

	const result = await mammoth.convertToHtml(
		{ buffer },
		{
			styleMap,
			ignoreEmptyParagraphs: false,
			transformDocument: (document: MammothElement) => {
				describe(document)
				let tableIndex = 0
				walk(document, node => {
					if (node.type === "table") {
						// Word marks layout rows as "header rows"; as <th> they would turn bold and centered.
						if (tableBorders[tableIndex] === false) node.styleName = "__pt_borderless"
						tableIndex += 1
					}
					if (node.type === "tableRow") node.isHeader = false
				})
				return document
			},
			convertImage: mammoth.images.imgElement(async image => {
				const size = sizes[imageIndex]
				imageIndex += 1
				const src = `data:${image.contentType};base64,${await image.readAsBase64String()}`
				return (
					size ? { src, width: String(size.width), height: String(size.height) } : { src }
				) as {
					src: string
				}
			}),
		}
	)

	return sanitizePersonalTemplateHtml(layoutClassesToStyles(result.value))
}
