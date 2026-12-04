/**
 * PDFs signed elsewhere (Dropbox Sign, DocuSign, Adobe Acrobat Sign), sealed end to end.
 *
 * The untouched upload is the evidence; the notarized copy is sealed from a working copy whose
 * prior signatures are flattened. These cases seal that working copy the way the notarize flow
 * does (the ENP signature, then the platform seal on top) and check the result as a reader would:
 * every reference resolves, the form lists exactly the new signatures, and both verify over the
 * byte ranges they claim. The same files were checked with pyHanko and pikepdf on the box (see
 * the PR report); set PRESIGNED_SEAL_OUT to a directory to write them out for that.
 */

import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import forge from "node-forge"
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFRef } from "pdf-lib"
import { beforeAll, describe, expect, it } from "vitest"

import { parseP12 } from "./parse-p12.js"
import { hasPdfSignature, sanitizePdfForSigning } from "./pdf-sanitize.js"
import { danglingReferences } from "./prior-signatures.js"
import { signPdfPades } from "./sign-pades.js"
import { TrustAnchorStore } from "./trust-anchors.js"
import { verifyPadesSignatures } from "./verify-pades.js"

const FIXTURES = join(
	dirname(fileURLToPath(import.meta.url)),
	"../../contracts/src/utils/__fixtures__/presigned-pdf"
)
const fixture = (name: string) => new Uint8Array(readFileSync(join(FIXTURES, name)))
const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")

const PASSWORD = "fixture-pass-1"

/** A throwaway CA and leaf, built per run. Never the platform CA. */
function buildKeystore(commonName: string): { p12: Uint8Array; caPem: string } {
	const now = Date.now()
	const caKeys = forge.pki.rsa.generateKeyPair(2048)
	const ca = forge.pki.createCertificate()
	ca.publicKey = caKeys.publicKey
	ca.serialNumber = "01"
	ca.validity.notBefore = new Date(now - 86_400_000)
	ca.validity.notAfter = new Date(now + 10 * 86_400_000)
	const caName = [
		{ shortName: "CN", value: "Fixture Seal Test CA" },
		{ shortName: "C", value: "PH" },
	]
	ca.setSubject(caName)
	ca.setIssuer(caName)
	ca.setExtensions([{ name: "basicConstraints", cA: true }])
	ca.sign(caKeys.privateKey, forge.md.sha256.create())

	const leafKeys = forge.pki.rsa.generateKeyPair(2048)
	const leaf = forge.pki.createCertificate()
	leaf.publicKey = leafKeys.publicKey
	leaf.serialNumber = "0a1b2d"
	leaf.validity.notBefore = new Date(now - 3600_000)
	leaf.validity.notAfter = new Date(now + 10 * 86_400_000)
	leaf.setSubject([
		{ shortName: "CN", value: commonName },
		{ shortName: "C", value: "PH" },
	])
	leaf.setIssuer(caName)
	leaf.setExtensions([
		{ name: "basicConstraints", cA: false },
		{ name: "keyUsage", critical: true, digitalSignature: true },
	])
	leaf.sign(caKeys.privateKey, forge.md.sha256.create())
	const der = forge.asn1
		.toDer(forge.pkcs12.toPkcs12Asn1(leafKeys.privateKey, [leaf], PASSWORD, { algorithm: "3des" }))
		.getBytes()
	return { p12: new Uint8Array(Buffer.from(der, "binary")), caPem: forge.pki.certificateToPem(ca) }
}

let enp: { p12: Uint8Array; caPem: string }
let seal: { p12: Uint8Array; caPem: string }

beforeAll(() => {
	enp = buildKeystore("Atty. Fixture Enp")
	seal = buildKeystore("Fixture Platform Seal")
})

/** The notarize flow's two signatures: the ENP's, then the platform seal over it. */
async function sealWorkingCopy(working: Uint8Array): Promise<Uint8Array> {
	const enpSigned = await signPdfPades({
		pdf: working,
		p12: enp.p12,
		passphrase: PASSWORD,
		certificate: parseP12(enp.p12, PASSWORD).summary,
		reason: "Notarized",
	})
	const sealed = await signPdfPades({
		pdf: enpSigned.bytes,
		p12: seal.p12,
		passphrase: PASSWORD,
		certificate: parseP12(seal.p12, PASSWORD).summary,
		reason: "Sealed",
	})
	// The seal extends the ENP-signed file; it never rewrites it.
	expect(Buffer.from(sealed.normalizedInput)).toEqual(Buffer.from(enpSigned.bytes))
	return sealed.bytes
}

/** Fields listed by the form, each resolved: none may be missing or null. */
async function formSignatureFields(pdf: Uint8Array): Promise<PDFDict[]> {
	const document = await PDFDocument.load(pdf, { updateMetadata: false })
	expect(danglingReferences(document)).toEqual([])
	const acroForm = document.catalog.lookupMaybe(PDFName.of("AcroForm"), PDFDict)
	const fields = acroForm?.lookupMaybe(PDFName.of("Fields"), PDFArray)
	const out: PDFDict[] = []
	for (const entry of fields?.asArray() ?? []) {
		expect(entry).toBeInstanceOf(PDFRef)
		const field = document.context.lookup(entry)
		expect(field).toBeInstanceOf(PDFDict)
		out.push(field as PDFDict)
	}
	return out
}

const CASES = [
	["docusign-like-xrefstream-signed.pdf", { pages: 2, certified: false }],
	["big-signed-certified.pdf", { pages: 30, certified: true }],
	["signed-certified-nochange.pdf", { pages: 2, certified: true }],
	["signed-approval.pdf", { pages: 2, certified: false }],
	["signed-visible-xrefstream.pdf", { pages: 2, certified: false }],
] as const

describe("sealing a PDF signed elsewhere", () => {
	it.each(CASES)("%s: the working copy flattens the prior signature", async (name, expected) => {
		const original = fixture(name)
		const before = sha256(original)
		const { bytes: working, changed } = await sanitizePdfForSigning(original, {
			priorSignatures: "flatten",
		})

		// The evidence is never touched; only a copy is rewritten.
		expect(sha256(original)).toBe(before)
		expect(changed).toBe(true)
		expect(hasPdfSignature(working)).toBe(false)
		const document = await PDFDocument.load(working, { updateMetadata: false })
		expect(document.getPageCount()).toBe(expected.pages)
		expect(danglingReferences(document)).toEqual([])
		expect(document.catalog.has(PDFName.of("Perms"))).toBe(false)
		expect(document.catalog.has(PDFName.of("AcroForm"))).toBe(false)
		// Classic cross-reference table: what the signing placeholder extends.
		expect(Buffer.from(working).toString("latin1")).toMatch(/\nxref\n0 \d+\n/)

		// Deterministic, so the placement backdrop and Complete read the same document.
		const again = await sanitizePdfForSigning(original, { priorSignatures: "flatten" })
		expect(Buffer.from(again.bytes)).toEqual(Buffer.from(working))
		// Default (countersigning our own signatures): still untouched.
		const kept = await sanitizePdfForSigning(original)
		expect(kept.changed).toBe(false)
		expect(Buffer.from(kept.bytes)).toEqual(Buffer.from(original))
	})

	it.each(CASES)(
		"%s: seals end to end, both signatures verify and the form is consistent",
		async name => {
			const { bytes: working } = await sanitizePdfForSigning(fixture(name), {
				priorSignatures: "flatten",
			})
			const sealed = await sealWorkingCopy(working)

			const out = process.env.PRESIGNED_SEAL_OUT
			if (out) {
				mkdirSync(out, { recursive: true })
				writeFileSync(join(out, `sealed-${name}`), sealed)
				// Public test CA certificates only, so a verifier can check the chains.
				writeFileSync(join(out, "trust-enp-ca.pem"), enp.caPem)
				writeFileSync(join(out, "trust-seal-ca.pem"), seal.caPem)
			}

			const verdicts = verifyPadesSignatures(sealed, {
				anchors: TrustAnchorStore.fromPem([enp.caPem, seal.caPem]),
			})
			expect(verdicts.signatures).toHaveLength(2)
			for (const verdict of verdicts.signatures) {
				expect(verdict.signatureIntact).toBe(true)
				expect(verdict.chainTrusted).toBe(true)
				expect(verdict.failureReason).toBeNull()
			}
			expect(verdicts.signatures.at(-1)!.coversWholeDocument).toBe(true)

			// Exactly the two new signature fields, each with a signature value.
			const fields = await formSignatureFields(sealed)
			expect(fields).toHaveLength(2)
			const document = await PDFDocument.load(sealed, { updateMetadata: false })
			for (const field of fields) {
				expect(field.lookup(PDFName.of("FT"))).toBe(PDFName.of("Sig"))
				const value = field.lookupMaybe(PDFName.of("V"), PDFDict)
				expect(value?.has(PDFName.of("ByteRange"))).toBe(true)
			}
			expect(document.catalog.has(PDFName.of("Perms"))).toBe(false)
		}
	)

	it("keeps a visible prior signature visible: its appearance is drawn on the page", async () => {
		const { bytes: working } = await sanitizePdfForSigning(
			fixture("signed-visible-xrefstream.pdf"),
			{ priorSignatures: "flatten" }
		)
		const document = await PDFDocument.load(working, { updateMetadata: false })
		const page = document.getPage(0)
		expect(page.node.Annots()).toBeUndefined()
		const xobjects = page.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict)
		const names = xobjects?.keys().map(key => key.asString()) ?? []
		const drawnName = names.find(key => key.startsWith("/QPriorSig"))
		expect(drawnName).toBeDefined()
		const form = document.context.lookup(xobjects!.get(PDFName.of(drawnName!.slice(1))))
		expect(form).toBeInstanceOf(PDFRawStream)
		// Placed on the original widget rectangle (100 600 300 660).
		const contents = await pageContentText(document, 0)
		expect(contents).toMatch(new RegExp(`cm ${drawnName} Do`))
		expect(contents).toMatch(/ 100 600 cm|\s100(\.\d+)? 600(\.\d+)? cm/)
	})
})

async function pageContentText(document: PDFDocument, index: number): Promise<string> {
	const { decodePDFRawStream } = await import("pdf-lib")
	const contents = document.getPage(index).node.Contents()
	const streams = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : []
	return streams
		.map(entry => {
			const stream = entry instanceof PDFRef ? document.context.lookup(entry) : entry
			return stream instanceof PDFRawStream
				? Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1")
				: ""
		})
		.join("\n")
}
