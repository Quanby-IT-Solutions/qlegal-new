import { createHash } from "node:crypto"
import {
	decodePDFRawStream,
	PDFArray,
	PDFDict,
	PDFDocument,
	PDFHexString,
	PDFName,
	PDFNumber,
	PDFRawStream,
	PDFStream,
	PDFString,
} from "pdf-lib"

import { PDFA_OUTPUT_CONDITION, readPdfaAsset } from "./pdfa-assets"

/** Written as Producer and pdf:Producer. */
const PDFA_PRODUCER = "Notario.PH Qsign (pdf-lib)"

/** Annotation flags (ISO 32000-1, 12.5.3). */
const FLAG_INVISIBLE = 1
const FLAG_HIDDEN = 2
const FLAG_PRINT = 4
const FLAG_NO_VIEW = 32
const FLAG_TOGGLE_NO_VIEW = 256

/**
 * True when the document's XMP declares PDF/A-2 (`pdfaid:part` 2), which is what Ghostscript
 * writes when the upload was converted. Only such a package is finalized and claims PDF/A-2b:
 * a page that was never converted may carry unembedded fonts, so the claim would be false.
 */
export async function isPdfA2Document(bytes: Uint8Array): Promise<boolean> {
	try {
		const pdf = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true })
		const xmp = readXmp(pdf)
		return xmp !== null && /pdfaid:part(?:\s*=\s*["']|\s*>\s*)2\b/.test(xmp)
	} catch {
		return false
	}
}

function readXmp(pdf: PDFDocument): string | null {
	const stream = pdf.catalog.lookupMaybe(PDFName.of("Metadata"), PDFStream)
	if (!stream) return null
	const raw =
		stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : stream.getContents()
	return Buffer.from(raw).toString("utf8")
}

/**
 * Turns the composed (unsigned) package into PDF/A-2b, the last pdf-lib save before signing.
 *
 * - XMP metadata: a fresh, uncompressed packet with `pdfaid:part` 2 and `conformance` B, and the
 *   document information dictionary rewritten to say exactly the same thing (6.6.2.3).
 * - One OutputIntent, `GTS_PDFA1`, with the bundled sRGB profile. It replaces Ghostscript's so
 *   every OutputIntent shares one profile (6.2.3).
 * - Every annotation printable and not hidden (6.3.2). The verification links carry no `/F`.
 * - No `NeedAppearances` (6.4.1).
 * - A trailer `/ID` (6.1.3). The signing placeholders copy it into each later trailer.
 * - A classic cross-reference table, which the signing placeholder needs anyway.
 *
 * The signatures are incremental updates that leave this revision untouched, and the signing
 * step's own re-save keeps the catalog and the information dictionary as they are.
 */
export async function finalizePdfA(bytes: Uint8Array, now: Date = new Date()): Promise<Uint8Array> {
	const pdf = await PDFDocument.load(bytes, { updateMetadata: false })
	const context = pdf.context
	const catalog = pdf.catalog
	const instant = new Date(Math.floor(now.getTime() / 1000) * 1000)

	const metadata = {
		title: pdf.getTitle()?.trim() || undefined,
		author: pdf.getAuthor()?.trim() || undefined,
		subject: pdf.getSubject()?.trim() || undefined,
		keywords: pdf.getKeywords()?.trim() || undefined,
		creator: "Notario.PH",
		producer: PDFA_PRODUCER,
		created: wholeSeconds(pdf.getCreationDate()) ?? instant,
		modified: instant,
	}

	const info = PDFDict.withContext(context)
	if (metadata.title) info.set(PDFName.of("Title"), PDFHexString.fromText(metadata.title))
	if (metadata.author) info.set(PDFName.of("Author"), PDFHexString.fromText(metadata.author))
	if (metadata.subject) info.set(PDFName.of("Subject"), PDFHexString.fromText(metadata.subject))
	if (metadata.keywords) info.set(PDFName.of("Keywords"), PDFHexString.fromText(metadata.keywords))
	info.set(PDFName.of("Creator"), PDFHexString.fromText(metadata.creator))
	info.set(PDFName.of("Producer"), PDFHexString.fromText(metadata.producer))
	info.set(PDFName.of("CreationDate"), PDFString.fromDate(metadata.created))
	info.set(PDFName.of("ModDate"), PDFString.fromDate(metadata.modified))
	context.trailerInfo.Info = context.register(info)

	const xmp = Buffer.from(xmpPacket(metadata), "utf8")
	const metadataStream = context.stream(xmp, { Type: "Metadata", Subtype: "XML" })
	catalog.set(PDFName.of("Metadata"), context.register(metadataStream))

	const profile = context.flateStream(readPdfaAsset("sRGB2014.icc"), { N: 3 })
	const outputIntent = context.obj({
		Type: "OutputIntent",
		S: "GTS_PDFA1",
		OutputConditionIdentifier: PDFString.of(PDFA_OUTPUT_CONDITION),
		Info: PDFString.of(PDFA_OUTPUT_CONDITION),
		RegistryName: PDFString.of("http://www.color.org"),
		DestOutputProfile: context.register(profile),
	})
	catalog.set(PDFName.of("OutputIntents"), context.obj([context.register(outputIntent)]))

	catalog.lookupMaybe(PDFName.of("AcroForm"), PDFDict)?.delete(PDFName.of("NeedAppearances"))
	makeAnnotationsPrintable(pdf)

	if (!context.trailerInfo.ID) {
		const id = createHash("md5").update(bytes).update(instant.toISOString()).digest("hex")
		context.trailerInfo.ID = context.obj([PDFHexString.of(id), PDFHexString.of(id)])
	}

	return pdf.save({ useObjectStreams: false })
}

function wholeSeconds(date: Date | undefined): Date | undefined {
	if (!date || Number.isNaN(date.getTime())) return undefined
	return new Date(Math.floor(date.getTime() / 1000) * 1000)
}

function makeAnnotationsPrintable(pdf: PDFDocument): void {
	for (const page of pdf.getPages()) {
		const annotations = page.node.lookupMaybe(PDFName.of("Annots"), PDFArray)
		if (!annotations) continue
		for (let index = 0; index < annotations.size(); index += 1) {
			const annotation = annotations.lookupMaybe(index, PDFDict)
			if (!annotation) continue
			if (annotation.lookupMaybe(PDFName.of("Subtype"), PDFName)?.asString() === "/Popup") continue
			const current = annotation.lookupMaybe(PDFName.of("F"), PDFNumber)?.asNumber() ?? 0
			const cleared =
				(current | FLAG_PRINT) &
				~(FLAG_INVISIBLE | FLAG_HIDDEN | FLAG_NO_VIEW | FLAG_TOGGLE_NO_VIEW)
			if (cleared !== current || !annotation.has(PDFName.of("F"))) {
				annotation.set(PDFName.of("F"), PDFNumber.of(cleared))
			}
		}
	}
}

type XmpFields = {
	title?: string
	author?: string
	subject?: string
	keywords?: string
	creator: string
	producer: string
	created: Date
	modified: Date
}

function xmpPacket(fields: XmpFields): string {
	const date = (value: Date) => value.toISOString().replace(/\.\d{3}Z$/, "Z")
	const lines = [
		'<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>',
		'<x:xmpmeta xmlns:x="adobe:ns:meta/">',
		'<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
		'<rdf:Description rdf:about=""',
		' xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"',
		' xmlns:dc="http://purl.org/dc/elements/1.1/"',
		' xmlns:xmp="http://ns.adobe.com/xap/1.0/"',
		' xmlns:pdf="http://ns.adobe.com/pdf/1.3/">',
		"<pdfaid:part>2</pdfaid:part>",
		"<pdfaid:conformance>B</pdfaid:conformance>",
		`<xmp:CreateDate>${date(fields.created)}</xmp:CreateDate>`,
		`<xmp:ModifyDate>${date(fields.modified)}</xmp:ModifyDate>`,
		`<xmp:MetadataDate>${date(fields.modified)}</xmp:MetadataDate>`,
		`<xmp:CreatorTool>${escapeXml(fields.creator)}</xmp:CreatorTool>`,
		`<pdf:Producer>${escapeXml(fields.producer)}</pdf:Producer>`,
	]
	if (fields.keywords) lines.push(`<pdf:Keywords>${escapeXml(fields.keywords)}</pdf:Keywords>`)
	if (fields.title) {
		lines.push(
			`<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(fields.title)}</rdf:li></rdf:Alt></dc:title>`
		)
	}
	if (fields.author) {
		lines.push(
			`<dc:creator><rdf:Seq><rdf:li>${escapeXml(fields.author)}</rdf:li></rdf:Seq></dc:creator>`
		)
	}
	if (fields.subject) {
		lines.push(
			`<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(fields.subject)}</rdf:li></rdf:Alt></dc:description>`
		)
	}
	lines.push("</rdf:Description>", "</rdf:RDF>", "</x:xmpmeta>", '<?xpacket end="w"?>')
	return lines.join("\n")
}

function escapeXml(value: string): string {
	return (
		value
			.replace(/&/g, "&amp;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;")
			.replace(/"/g, "&quot;")
			// XML 1.0 has no representation for most control characters.
			.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
	)
}
