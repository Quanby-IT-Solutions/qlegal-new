import { createHash } from "node:crypto"

import { type TimestampAuthority } from "./timestamp.js"
import { CertificateError } from "./types.js"

/**
 * Bytes reserved for the document timestamp token.
 *
 * A TSA token with its certificate chain runs 4–8 KB; 16 KB leaves room for an
 * authority that ships a long chain. The reservation is fixed before the token
 * exists, so it cannot be sized to fit — an undersized one is a hard failure,
 * never a silently omitted timestamp.
 */
const TOKEN_RESERVATION = 16384

/**
 * Append a PAdES document timestamp, raising B-LT to B-LTA.
 *
 * ## What a document timestamp is, and why it is not the same as SC3's
 *
 * SC3 timestamps the SIGNATURE — proof of when a person signed. This
 * timestamps the WHOLE DOCUMENT including its DSS — proof that the validation
 * material was already in place at a known time. That is what makes B-LTA
 * archival: when the signer's certificate eventually expires, the document
 * timestamp shows the evidence predated the expiry.
 *
 * ## How it is written
 *
 * A second signature dictionary, `/Type /DocTimeStamp` with subfilter
 * `ETSI.RFC3161`, appended as an incremental update. Its `/Contents` holds the
 * RFC 3161 token over its own `/ByteRange` — which spans the entire file apart
 * from that one gap. The earlier signature's bytes are untouched, so it keeps
 * verifying.
 *
 * ## Why the writing is two-pass
 *
 * `/ByteRange` has to state byte offsets that only exist once the update has
 * been laid out, and `/Contents` has to hold a token over bytes that include
 * the finished `/ByteRange`. The update is therefore emitted once with
 * placeholder values of the FINAL width, then patched in place — so nothing
 * moves between the two passes.
 */
export async function addDocumentTimestamp(
	pdfBytes: Uint8Array,
	tsa: TimestampAuthority,
	options: { pdfa?: boolean } = {}
): Promise<{ bytes: Uint8Array; genTime: Date | null }> {
	const pdf = Buffer.from(pdfBytes)
	const layout = readLayout(pdf)

	if (!layout) {
		throw new CertificateError(
			"MALFORMED",
			"This document's structure could not be read, so a document timestamp cannot be added."
		)
	}

	// ---- pass 1: lay the update out with placeholders of final width -----
	const sigNumber = layout.size
	const fieldNumber = layout.size + 1
	const catalogNumber = layout.catalogNumber
	const acroFormNumber = layout.acroFormNumber ?? layout.size + 2
	const nextSize = Math.max(layout.size + 3, acroFormNumber + 1)

	const contentsPlaceholder = "0".repeat(TOKEN_RESERVATION * 2)
	// Widths are fixed so the patched values cannot change any offset.
	const byteRangePlaceholder = `[${"0".repeat(10)} ${"0".repeat(10)} ${"0".repeat(10)} ${"0".repeat(10)}]`

	let out = pdf.toString("latin1")
	if (!out.endsWith("\n")) out += "\n"

	const offsets = new Map<number, number>()
	const emit = (number: number, body: string) => {
		offsets.set(number, out.length)
		out += `${number} 0 obj\n${body}\nendobj\n`
	}

	// The signature dictionary. `/Contents` sits between the two ByteRange
	// halves, which is the gap the token fills.
	offsets.set(sigNumber, out.length)
	const sigPrefix = `${sigNumber} 0 obj\n<< /Type /DocTimeStamp /Filter /Adobe.PPKLite /SubFilter /ETSI.RFC3161 /ByteRange `
	out += sigPrefix
	const byteRangeStart = out.length
	out += byteRangePlaceholder
	out += " /Contents <"
	const contentsStart = out.length
	out += contentsPlaceholder
	out += ">\n>>\nendobj\n"

	// A hidden widget so conformant readers list the timestamp as a field.
	// Zero-sized and flagged hidden: it is evidence, not something to look at.
	// PDF/A forbids the Hidden flag and requires Print (ISO 19005-2, 6.3.2); the widget is
	// still zero-sized, so nothing is drawn either way.
	const widgetFlags = options.pdfa ? 4 : 2
	emit(
		fieldNumber,
		`<< /Type /Annot /Subtype /Widget /FT /Sig /Rect [0 0 0 0] /F ${widgetFlags} /T (DocumentTimestamp) /V ${sigNumber} 0 R /P ${layout.firstPageNumber} 0 R >>`
	)

	emit(
		acroFormNumber,
		layout.acroFormBody
			? mergeAcroForm(layout.acroFormBody, fieldNumber)
			: `<< /Fields [ ${fieldNumber} 0 R ] /SigFlags 3 >>`
	)

	emit(catalogNumber, mergeCatalog(layout.catalogBody, acroFormNumber))

	const xrefStart = out.length
	out += buildXref([sigNumber, fieldNumber, acroFormNumber, catalogNumber], offsets)
	out += `trailer\n<< /Size ${nextSize} /Root ${catalogNumber} 0 R${
		layout.idEntry ? ` /ID ${layout.idEntry}` : ""
	} /Prev ${layout.startxref} >>\nstartxref\n${xrefStart}\n%%EOF\n`

	// ---- pass 2: compute the real ByteRange, then the token --------------
	const total = out.length
	const gapStart = contentsStart - 1 // include the '<'
	const gapEnd = contentsStart + contentsPlaceholder.length + 1 // and the '>'
	const byteRange = [0, gapStart, gapEnd, total - gapEnd]

	const rendered = `[${byteRange.map(value => String(value).padStart(10, "0")).join(" ")}]`
	if (rendered.length !== byteRangePlaceholder.length) {
		throw new CertificateError(
			"MALFORMED",
			"The document is too large for the reserved byte-range field."
		)
	}
	out = out.slice(0, byteRangeStart) + rendered + out.slice(byteRangeStart + rendered.length)

	const buffer = Buffer.from(out, "latin1")
	const covered = Buffer.concat([
		buffer.subarray(byteRange[0]!, byteRange[0]! + byteRange[1]!),
		buffer.subarray(byteRange[2]!, byteRange[2]! + byteRange[3]!),
	])

	const token = await tsa.stamp(new Uint8Array(createHash("sha256").update(covered).digest()))
	const tokenHex = Buffer.from(token.der).toString("hex").toUpperCase()

	if (tokenHex.length > contentsPlaceholder.length) {
		throw new CertificateError(
			"MALFORMED",
			"The timestamp token is larger than the space reserved for it."
		)
	}

	const padded = tokenHex.padEnd(contentsPlaceholder.length, "0")
	buffer.write(padded, contentsStart, "latin1")

	return { bytes: new Uint8Array(buffer), genTime: token.genTime }
}

/** Fixed-width xref entries covering the appended objects. */
function buildXref(numbers: number[], offsets: Map<number, number>): string {
	const sorted = [...new Set(numbers)].sort((a, b) => a - b)
	const runs: number[][] = []
	for (const number of sorted) {
		const current = runs[runs.length - 1]
		if (current && number === current[current.length - 1]! + 1) current.push(number)
		else runs.push([number])
	}

	let section = "xref\n"
	for (const run of runs) {
		section += `${run[0]} ${run.length}\n`
		for (const number of run) {
			section += `${String(offsets.get(number)).padStart(10, "0")} 00000 n \n`
		}
	}
	return section
}

type Layout = {
	startxref: number
	size: number
	catalogNumber: number
	catalogBody: string
	acroFormNumber: number | null
	acroFormBody: string | null
	firstPageNumber: number
	idEntry: string | null
}

function readLayout(pdf: Buffer): Layout | null {
	const text = pdf.toString("latin1")

	const startxref = [...text.matchAll(/startxref\s+(\d+)/g)].pop()
	const sizeMatch = [...text.matchAll(/\/Size\s+(\d+)/g)].pop()
	const rootMatch = [...text.matchAll(/\/Root\s+(\d+)\s+(\d+)\s+R/g)].pop()
	if (!startxref || !sizeMatch || !rootMatch) return null

	const catalogNumber = Number(rootMatch[1])
	const catalogBody = readObjectBody(text, catalogNumber)
	if (!catalogBody) return null

	const acroFormRef = /\/AcroForm\s+(\d+)\s+0\s+R/.exec(catalogBody)
	const acroFormNumber = acroFormRef ? Number(acroFormRef[1]) : null
	const acroFormBody = acroFormNumber !== null ? readObjectBody(text, acroFormNumber) : null

	// Any page object will do for the hidden widget's /P; the first one found is
	// stable and always present in a valid document.
	const pageMatch = [...text.matchAll(/(\d+)\s+0\s+obj\s*<<[^>]*\/Type\s*\/Page[^s]/g)][0]
	const firstPageNumber = pageMatch ? Number(pageMatch[1]) : catalogNumber

	const idMatch = [...text.matchAll(/\/ID\s*(\[[^\]]*\])/g)].pop()

	return {
		startxref: Number(startxref[1]),
		// `/Size` from the most recent trailer is authoritative: it IS the next
		// free object number. Scanning the file for `N 0 obj` instead would read
		// matches out of embedded binary streams — a DSS holds raw DER, and a
		// certificate whose bytes happen to spell an object header would push the
		// next number somewhere arbitrary.
		size: Number(sizeMatch[1]),
		catalogNumber,
		catalogBody,
		acroFormNumber,
		acroFormBody,
		firstPageNumber,
		idEntry: idMatch ? idMatch[1]! : null,
	}
}

function readObjectBody(text: string, number: number): string | null {
	const pattern = new RegExp(`(?:^|[^0-9])${number}\\s+0\\s+obj([\\s\\S]*?)endobj`, "g")
	const last = [...text.matchAll(pattern)].pop()
	return last ? last[1]!.trim() : null
}

/** The AcroForm with the timestamp field appended to `/Fields`. */
function mergeAcroForm(body: string, fieldNumber: number): string {
	const fields = /\/Fields\s*\[([\s\S]*?)\]/.exec(body)

	if (fields) {
		// Existing signature fields must survive: dropping them would detach the
		// signature already on the document from its form.
		return body.replace(/\/Fields\s*\[([\s\S]*?)\]/, `/Fields [${fields[1]} ${fieldNumber} 0 R ]`)
	}

	const close = body.lastIndexOf(">>")
	return `${body.slice(0, close)} /Fields [ ${fieldNumber} 0 R ] ${body.slice(close)}`
}

/** The catalog pointing at the (possibly new) AcroForm. */
function mergeCatalog(body: string, acroFormNumber: number): string {
	const reference = `/AcroForm ${acroFormNumber} 0 R`

	if (/\/AcroForm\s+\d+\s+0\s+R/.test(body)) {
		return body.replace(/\/AcroForm\s+\d+\s+0\s+R/, reference)
	}

	const close = body.lastIndexOf(">>")
	if (close === -1) {
		throw new CertificateError("MALFORMED", "The document catalog could not be rewritten.")
	}
	return `${body.slice(0, close)} ${reference} ${body.slice(close)}`
}
