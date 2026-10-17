import mammoth from "mammoth"
import sanitizeHtml from "sanitize-html"

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

const ALIGNMENTS = [/^left$/, /^right$/, /^center$/, /^justify$/]
const LENGTH = [/^\d+(\.\d+)?(px|%)$/]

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
		img: ["src", "alt", "width", "height"],
		th: ["colspan", "rowspan", "colwidth", "style"],
		td: ["colspan", "rowspan", "colwidth", "style"],
		col: ["style"],
		p: ["style"],
		h1: ["style"],
		h2: ["style"],
		h3: ["style"],
		h4: ["style"],
	},
	allowedStyles: {
		"*": { "text-align": ALIGNMENTS },
		"col": { "width": LENGTH, "min-width": LENGTH },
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

/**
 * DOCX → editable HTML. Keeps headings, bold/italic/underline, lists, tables and images;
 * Word's fonts, exact spacing, page headers/footers and paragraph alignment do not carry over.
 */
export async function convertDocxToPersonalTemplateHtml(buffer: Buffer): Promise<string> {
	const result = await mammoth.convertToHtml({ buffer }, { styleMap: ["u => u"] })
	return sanitizePersonalTemplateHtml(result.value)
}
