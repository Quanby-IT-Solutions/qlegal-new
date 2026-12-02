import {
	PDFArray,
	PDFDict,
	PDFName,
	PDFNumber,
	PDFRawStream,
	PDFRef,
	PDFStream,
	type PDFDocument,
	type PDFObject,
} from "pdf-lib"

/**
 * Prior digital signatures (Dropbox Sign, DocuSign, Adobe Acrobat Sign, …) on the working copy a
 * document is sealed from.
 *
 * The untouched upload is the evidence (kept as `<key>.signed-original` with its SHA-256); the
 * notarized copy carries the notarial seal. The working copy is a rewrite, so the prior signatures
 * in it can no longer verify. Rather than leave a broken signature field (or one the signing
 * placeholder mangles), each one is FLATTENED:
 *
 * - a visible signature's appearance is drawn onto its page exactly where it was, so the page
 *   looks the same;
 * - its widget leaves the page's `/Annots`, its field leaves `/AcroForm /Fields` (and any parent's
 *   `/Kids`), and the field, widget and signature dictionaries are deleted;
 * - `/Perms` (DocMDP / UR3, which point at those signatures), `/DSS` (their validation data) and
 *   `/SigFlags` go; an `/AcroForm` left with no fields goes too. Other form fields are kept.
 *
 * Every reference that remains resolves: a reference to a deleted object is refused (thrown), never
 * written.
 */
export type FlattenedPriorSignatures = {
	/** Signature fields removed. */
	fields: number
	/** Visible appearances drawn onto pages. */
	drawn: number
	/** The file was certified (it had `/Perms`), recorded on the upload's evidence row. */
	hadPerms: boolean
}

const SIG = PDFName.of("Sig")
const FT = PDFName.of("FT")
const PARENT = PDFName.of("Parent")
const KIDS = PDFName.of("Kids")
const FIELDS = PDFName.of("Fields")
const ANNOTS = PDFName.of("Annots")
const BYTE_RANGE = PDFName.of("ByteRange")
const HIDDEN_FLAGS = 2 | 32 // Hidden, NoView

function fieldType(document: PDFDocument, dict: PDFDict): PDFName | undefined {
	let node: PDFDict | undefined = dict
	for (let depth = 0; node && depth < 32; depth += 1) {
		const ft = node.lookupMaybe(FT, PDFName)
		if (ft) return ft
		node = node.lookupMaybe(PARENT, PDFDict)
	}
	return undefined
}

function isSignatureNode(document: PDFDocument, dict: PDFDict): boolean {
	return fieldType(document, dict) === SIG
}

function numbers(array: PDFArray | undefined, length: number): number[] | null {
	if (!array || array.size() < length) return null
	const out: number[] = []
	for (let index = 0; index < length; index += 1) {
		const value = array.lookupMaybe(index, PDFNumber)
		if (!value) return null
		out.push(value.asNumber())
	}
	return out
}

/** The matrix that maps the appearance onto the widget's rectangle (PDF 32000-1, 12.5.5). */
function appearancePlacement(form: PDFDict, rect: number[]): number[] | null {
	const bbox = numbers(form.lookupMaybe(PDFName.of("BBox"), PDFArray), 4)
	if (!bbox) return null
	const [a, b, c, d, e, f] = numbers(form.lookupMaybe(PDFName.of("Matrix"), PDFArray), 6) ?? [
		1, 0, 0, 1, 0, 0,
	]
	const corners = [
		[bbox[0]!, bbox[1]!],
		[bbox[2]!, bbox[1]!],
		[bbox[0]!, bbox[3]!],
		[bbox[2]!, bbox[3]!],
	].map(([x, y]) => [a! * x! + c! * y! + e!, b! * x! + d! * y! + f!])
	const xs = corners.map(p => p[0]!)
	const ys = corners.map(p => p[1]!)
	const x0 = Math.min(...xs)
	const y0 = Math.min(...ys)
	const width = Math.max(...xs) - x0
	const height = Math.max(...ys) - y0
	if (!(width > 0 && height > 0)) return null
	const [rx0, ry0, rx1, ry1] = [
		Math.min(rect[0]!, rect[2]!),
		Math.min(rect[1]!, rect[3]!),
		Math.max(rect[0]!, rect[2]!),
		Math.max(rect[1]!, rect[3]!),
	]
	const sx = (rx1 - rx0) / width
	const sy = (ry1 - ry0) / height
	return [sx, 0, 0, sy, rx0 - x0 * sx, ry0 - y0 * sy]
}

function formatNumber(value: number): string {
	const rounded = Math.round(value * 10000) / 10000
	return Object.is(rounded, -0) ? "0" : String(rounded)
}

/** Draws a visible widget's normal appearance onto its page. False when there is nothing to draw. */
function drawAppearance(
	document: PDFDocument,
	pageIndex: number,
	widget: PDFDict,
	tag: number
): boolean {
	const flags = widget.lookupMaybe(PDFName.of("F"), PDFNumber)?.asNumber() ?? 0
	if (flags & HIDDEN_FLAGS) return false
	const rect = numbers(widget.lookupMaybe(PDFName.of("Rect"), PDFArray), 4)
	if (!rect || rect[0] === rect[2] || rect[1] === rect[3]) return false
	const ap = widget.lookupMaybe(PDFName.of("AP"), PDFDict)
	const normal = ap?.get(PDFName.of("N"))
	if (!normal) return false
	let formRef: PDFRef
	if (normal instanceof PDFRef) formRef = normal
	else if (normal instanceof PDFStream) formRef = document.context.register(normal)
	else return false
	const form = document.context.lookup(formRef)
	const formDict = form instanceof PDFRawStream || form instanceof PDFStream ? form.dict : null
	if (!formDict) return false
	formDict.set(PDFName.of("Type"), PDFName.of("XObject"))
	formDict.set(PDFName.of("Subtype"), PDFName.of("Form"))
	const placement = appearancePlacement(formDict, rect)
	if (!placement) return false

	const page = document.getPage(pageIndex)
	page.node.normalize()
	const name = page.node.newXObject(`QPriorSig${tag}-`, formRef)
	const begin = document.context.register(document.context.stream("q\n"))
	const end = document.context.register(document.context.stream("Q\n"))
	page.node.wrapContentStreams(begin, end)
	const draw = `q ${placement.map(formatNumber).join(" ")} cm ${name.toString()} Do Q\n`
	page.node.addContentStream(document.context.register(document.context.stream(draw)))
	return true
}

function refsIn(value: PDFObject | undefined, out: Set<string>): void {
	if (!value) return
	if (value instanceof PDFRef) out.add(value.toString())
	else if (value instanceof PDFArray) for (const item of value.asArray()) refsIn(item, out)
	else if (value instanceof PDFDict) for (const [, item] of value.entries()) refsIn(item, out)
	else if (value instanceof PDFRawStream || value instanceof PDFStream) refsIn(value.dict, out)
}

/** References in the document that point at no object. Empty for a consistent file. */
export function danglingReferences(document: PDFDocument): string[] {
	const live = new Set<string>()
	const used = new Set<string>()
	for (const [ref, object] of document.context.enumerateIndirectObjects()) {
		live.add(ref.toString())
		refsIn(object, used)
	}
	refsIn(document.context.trailerInfo.Root, used)
	refsIn(document.context.trailerInfo.Info, used)
	return [...used].filter(ref => !live.has(ref)).sort()
}

/**
 * Flattens every prior signature field of `document` in place (see the module comment). Throws
 * when the result would hold a reference to a deleted object.
 */
export function flattenPriorSignatures(document: PDFDocument): FlattenedPriorSignatures {
	const { context, catalog } = document
	const doomed = new Set<string>()
	const doomedRefs: PDFRef[] = []
	const doom = (ref: PDFObject | undefined) => {
		if (ref instanceof PDFRef && !doomed.has(ref.toString())) {
			doomed.add(ref.toString())
			doomedRefs.push(ref)
		}
	}
	let drawn = 0
	let fields = 0

	// 1. Widgets on pages: draw visible appearances, then take them off the page.
	const pages = document.getPages()
	for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
		const node = pages[pageIndex]!.node
		const annots = node.lookupMaybe(ANNOTS, PDFArray)
		if (!annots) continue
		const kept: PDFObject[] = []
		for (const entry of annots.asArray()) {
			const annotation = context.lookupMaybe(entry, PDFDict)
			if (!annotation || !isSignatureNode(document, annotation)) {
				kept.push(entry)
				continue
			}
			if (drawAppearance(document, pageIndex, annotation, drawn)) drawn += 1
			doom(entry)
			doom(annotation.get(PDFName.of("V")))
		}
		if (kept.length !== annots.size()) {
			if (kept.length === 0) node.delete(ANNOTS)
			else node.set(ANNOTS, context.obj(kept))
		}
	}

	// 2. The form: drop signature fields (and their values) from /Fields and from parents' /Kids.
	const acroForm = catalog.lookupMaybe(PDFName.of("AcroForm"), PDFDict)
	const prune = (list: PDFArray): PDFObject[] => {
		const kept: PDFObject[] = []
		for (const entry of list.asArray()) {
			const field = context.lookupMaybe(entry, PDFDict)
			if (!field) continue // a null or missing entry is dropped, not kept dangling
			if (isSignatureNode(document, field)) {
				fields += 1
				doom(entry)
				doom(field.get(PDFName.of("V")))
				doom(field.get(PDFName.of("Lock")))
				const kids = field.lookupMaybe(KIDS, PDFArray)
				for (const kid of kids?.asArray() ?? []) doom(kid)
				continue
			}
			const kids = field.lookupMaybe(KIDS, PDFArray)
			if (kids) {
				const keptKids = prune(kids)
				if (keptKids.length === 0 && !field.has(FT)) continue
				field.set(KIDS, context.obj(keptKids))
			}
			kept.push(entry)
		}
		return kept
	}
	if (acroForm) {
		const list = acroForm.lookupMaybe(FIELDS, PDFArray)
		const kept = list ? prune(list) : []
		acroForm.delete(PDFName.of("SigFlags"))
		if (kept.length === 0) {
			doom(catalog.get(PDFName.of("AcroForm")))
			catalog.delete(PDFName.of("AcroForm"))
		} else {
			acroForm.set(FIELDS, context.obj(kept))
		}
	}

	// 3. Catalog entries that only describe the prior signatures.
	const hadPerms = catalog.has(PDFName.of("Perms"))
	for (const key of ["Perms", "DSS"]) {
		const value = catalog.get(PDFName.of(key))
		catalog.delete(PDFName.of(key))
		if (value instanceof PDFRef) doom(value)
	}

	// 4. Any signature dictionary left over (an earlier revision's, unreferenced now).
	for (const [ref, object] of context.enumerateIndirectObjects()) {
		const dict = object instanceof PDFDict ? object : null
		if (dict?.has(BYTE_RANGE) && dict.has(PDFName.of("Contents"))) doom(ref)
	}

	for (const ref of doomedRefs) context.delete(ref)
	const dangling = danglingReferences(document).filter(ref => doomed.has(ref))
	if (dangling.length > 0) {
		throw new Error(`a prior signature object is still referenced (${dangling.length})`)
	}
	return { fields, drawn, hadPerms }
}
