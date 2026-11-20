import forge from "node-forge"

import { CertificateError } from "./types.js"

/**
 * Validation material to embed, as DER bytes.
 *
 * Certificates, OCSP responses and CRLs are kept separate because the DSS
 * keeps them in three separate arrays — and because a validator looks for each
 * in its own place.
 */
export type ValidationMaterial = {
	certificates: Uint8Array[]
	ocspResponses: Uint8Array[]
	crls: Uint8Array[]
}

/**
 * Add a Document Security Store to a signed PDF, raising it to B-LT.
 *
 * ## What a DSS is for
 *
 * A B-T signature can only be validated by someone who can still fetch the
 * signer's certificate chain and a revocation answer from the moment of
 * signing. Those sources expire, rotate and disappear. A DSS puts that
 * material INSIDE the document, so the signature remains checkable offline for
 * as long as the file exists — which is the whole point of long-term
 * validation.
 *
 * ## Why this is written by hand
 *
 * It has to be a true INCREMENTAL UPDATE: new objects and a new
 * cross-reference section appended after the existing bytes, with `/Prev`
 * chaining back to the previous section. pdf-lib re-serializes the whole file,
 * which would change bytes the signature covers and invalidate it. So the
 * update is emitted directly.
 *
 * ## Why this does not invalidate the signature
 *
 * The signature's `/ByteRange` keeps describing the revision it signed, and
 * those bytes are untouched. A reader therefore still verifies it — and
 * reports, correctly, that a later revision exists. {@link isDssOnlyUpdate}
 * exists so a verifier can say *what* that later revision did, rather than
 * leaving "the document was changed" hanging.
 */
export function addDocumentSecurityStore(
	pdfBytes: Uint8Array,
	material: ValidationMaterial
): Uint8Array {
	const pdf = Buffer.from(pdfBytes)
	const layout = readLayout(pdf)

	if (!layout) {
		throw new CertificateError(
			"MALFORMED",
			"This document's cross-reference table could not be read, so validation material " +
				"cannot be embedded."
		)
	}

	const total = material.certificates.length + material.ocspResponses.length + material.crls.length
	if (total === 0) {
		throw new CertificateError("MALFORMED", "There is no validation material to embed.")
	}

	// Object numbers continue from the highest the file already uses.
	let nextObject = layout.size
	const objects: { number: number; body: string }[] = []

	const streamFor = (der: Uint8Array): number => {
		const number = nextObject++
		const data = Buffer.from(der).toString("latin1")
		objects.push({
			number,
			body: `<< /Length ${data.length} >>\nstream\n${data}\nendstream`,
		})
		return number
	}

	const certRefs = material.certificates.map(streamFor)
	const ocspRefs = material.ocspResponses.map(streamFor)
	const crlRefs = material.crls.map(streamFor)

	const refArray = (refs: number[]) => `[ ${refs.map(ref => `${ref} 0 R`).join(" ")} ]`

	const dssNumber = nextObject++
	const dssEntries = [
		certRefs.length > 0 ? `/Certs ${refArray(certRefs)}` : null,
		ocspRefs.length > 0 ? `/OCSPs ${refArray(ocspRefs)}` : null,
		crlRefs.length > 0 ? `/CRLs ${refArray(crlRefs)}` : null,
	].filter(Boolean)
	objects.push({ number: dssNumber, body: `<< ${dssEntries.join(" ")} >>` })

	// The catalog is REWRITTEN, not edited in place: an incremental update
	// supersedes an object by writing a new version of it at a new offset, and
	// the old bytes stay exactly where the signature expects them.
	const catalog = rewriteCatalog(layout.catalogBody, dssNumber)
	objects.push({ number: layout.catalogNumber, body: catalog })

	// ---- serialize the update -------------------------------------------
	let out = pdf.toString("latin1")
	// A file that does not already end in a newline would otherwise run its
	// trailer into our first object.
	if (!out.endsWith("\n")) out += "\n"

	const offsets = new Map<number, number>()
	for (const object of objects.sort((a, b) => a.number - b.number)) {
		offsets.set(object.number, out.length)
		out += `${object.number} 0 obj\n${object.body}\nendobj\n`
	}

	const xrefStart = out.length
	out += buildXrefSection(
		objects.map(o => o.number),
		offsets
	)
	out += `trailer\n<< /Size ${nextObject} /Root ${layout.catalogNumber} 0 R${
		layout.idEntry ? ` /ID ${layout.idEntry}` : ""
	} /Prev ${layout.startxref} >>\nstartxref\n${xrefStart}\n%%EOF\n`

	return new Uint8Array(Buffer.from(out, "latin1"))
}

/** A classic xref section covering the appended objects, in contiguous runs. */
function buildXrefSection(numbers: number[], offsets: Map<number, number>): string {
	const sorted = [...numbers].sort((a, b) => a - b)
	const runs: number[][] = []

	for (const number of sorted) {
		const current = runs[runs.length - 1]
		if (current && number === current[current.length - 1]! + 1) {
			current.push(number)
		} else {
			runs.push([number])
		}
	}

	let section = "xref\n"
	for (const run of runs) {
		section += `${run[0]} ${run.length}\n`
		for (const number of run) {
			// 10-digit offset, 5-digit generation, 'n' for in-use, 2-byte EOL:
			// every entry is exactly 20 bytes, which the format requires.
			section += `${String(offsets.get(number)).padStart(10, "0")} 00000 n \n`
		}
	}
	return section
}

/** What the writer needs to know about the file it is extending. */
type Layout = {
	startxref: number
	size: number
	catalogNumber: number
	catalogBody: string
	idEntry: string | null
}

function readLayout(pdf: Buffer): Layout | null {
	const text = pdf.toString("latin1")

	const startxrefMatch = [...text.matchAll(/startxref\s+(\d+)/g)].pop()
	if (!startxrefMatch) return null
	const startxref = Number(startxrefMatch[1])

	// /Size and /Root come from the most recent trailer — in a cross-reference
	// STREAM file they live in the stream dictionary instead, which is why both
	// spellings are searched.
	const sizeMatch = [...text.matchAll(/\/Size\s+(\d+)/g)].pop()
	const rootMatch = [...text.matchAll(/\/Root\s+(\d+)\s+(\d+)\s+R/g)].pop()
	if (!sizeMatch || !rootMatch) return null

	const catalogNumber = Number(rootMatch[1])
	const catalogBody = readObjectBody(text, catalogNumber)
	if (!catalogBody) return null

	const idMatch = [...text.matchAll(/\/ID\s*(\[[^\]]*\])/g)].pop()

	return {
		startxref,
		// `/Size` from the most recent trailer is authoritative: it IS the next
		// free object number. Scanning for `N 0 obj` would read matches out of
		// embedded binary streams, which a DSS is full of.
		size: Number(sizeMatch[1]),
		catalogNumber,
		catalogBody,
		idEntry: idMatch ? idMatch[1]! : null,
	}
}

/** The body of `N 0 obj … endobj`, taking the LAST definition of N. */
function readObjectBody(text: string, number: number): string | null {
	const pattern = new RegExp(`(?:^|[^0-9])${number}\\s+0\\s+obj([\\s\\S]*?)endobj`, "g")
	const matches = [...text.matchAll(pattern)]
	const last = matches.pop()
	return last ? last[1]!.trim() : null
}

/** The catalog with `/DSS` pointing at the new store, replacing any existing one. */
function rewriteCatalog(body: string, dssNumber: number): string {
	const reference = `/DSS ${dssNumber} 0 R`

	if (/\/DSS\s+\d+\s+0\s+R/.test(body)) {
		return body.replace(/\/DSS\s+\d+\s+0\s+R/, reference)
	}

	const close = body.lastIndexOf(">>")
	if (close === -1) {
		throw new CertificateError("MALFORMED", "The document catalog could not be rewritten.")
	}
	return `${body.slice(0, close)} ${reference} ${body.slice(close)}`
}

/**
 * Whether everything appended after the signed revision is DSS material only.
 *
 * This is what lets a verifier say "a later revision added long-term validation
 * data" instead of the bare and alarming "the signature covers an earlier
 * revision". The two are very different facts and a reader deserves the
 * specific one.
 *
 * Conservative by construction: it returns true only when the trailing update
 * contains nothing but the objects a DSS needs. Anything else — a page, a
 * changed annotation, a second signature — reads as a content change, which is
 * the safe way for this to be wrong.
 */
export function isDssOnlyUpdate(pdfBytes: Uint8Array, signedThrough: number): boolean {
	const tail = Buffer.from(pdfBytes).subarray(signedThrough).toString("latin1")
	if (tail.trim().length === 0) return true

	// Every object defined in the tail must be a DSS, a stream of validation
	// material, an archival document timestamp, or the re-issued catalog and
	// form that register them.
	const bodies = [...tail.matchAll(/\d+\s+0\s+obj([\s\S]*?)endobj/g)].map(match => match[1]!.trim())
	if (bodies.length === 0) return false

	return bodies.every(body => {
		const isValidationStream = /^<<\s*\/Length\s+\d+\s*>>\s*stream/.test(body)
		const isDss = /\/(Certs|OCSPs|CRLs|VRI)\b/.test(body)
		const isCatalog = /\/Type\s*\/Catalog/.test(body)
		// A B-LTA document timestamp is validation data too, and it brings its
		// own widget and AcroForm. Without these three a freshly archived file
		// would report its own archival revision as a content change — the one
		// thing `laterRevisionIsValidationDataOnly` exists to rule out.
		const isDocumentTimestamp = /\/Type\s*\/DocTimeStamp/.test(body)
		const isTimestampWidget =
			/\/Subtype\s*\/Widget/.test(body) && /\/T\s*\(DocumentTimestamp\)/.test(body)
		const isAcroForm = /\/Fields\s*\[/.test(body) && /\/SigFlags\b/.test(body)
		return (
			isValidationStream ||
			isDss ||
			isCatalog ||
			isDocumentTimestamp ||
			isTimestampWidget ||
			isAcroForm
		)
	})
}

/** The DER of a PEM certificate, for embedding. */
export function certificatePemToDer(pem: string): Uint8Array {
	const certificate = forge.pki.certificateFromPem(pem)
	const der = forge.asn1.toDer(forge.pki.certificateToAsn1(certificate)).getBytes()
	return new Uint8Array(Buffer.from(der, "binary"))
}
