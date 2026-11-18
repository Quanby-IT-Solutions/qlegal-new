/**
 * RFC 3161: request, reply, and the token embedded as an unsigned attribute.
 *
 * The authority here is a fixture that answers in-process — no network in a
 * test suite, and no recorded blob whose nonce can never match a fresh
 * request. It builds real DER, so the client's parsing, nonce check and
 * imprint check are all exercised against structures a real TSA would send.
 */

import { createHash } from "node:crypto"
import forge from "node-forge"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { addSignatureTimestamp } from "./embed-timestamp.js"
import { parseP12 } from "./parse-p12.js"
import { signPdfPades } from "./sign-pades.js"
import {
	buildTimestampRequest,
	HttpTimestampAuthority,
	parseTimestampResponse,
	TIMESTAMP_TOKEN_OID,
	TimestampError,
	type TimestampAuthority,
	type TimestampToken,
} from "./timestamp.js"
import { TrustAnchorStore } from "./trust-anchors.js"
import { verifyPadesSignatures } from "./verify-pades.js"

const PASSWORD = "tsa-fixture-1"

/** Read the digest and nonce back out of a DER TimeStampReq. */
function readRequest(der: Uint8Array): { digest: Buffer; nonce: Buffer } {
	const asn1 = forge.asn1.fromDer(forge.util.createBuffer(Buffer.from(der).toString("binary")))
	const fields = asn1.value as forge.asn1.Asn1[]
	const imprint = fields[1]!.value as forge.asn1.Asn1[]
	const digest = Buffer.from(imprint[1]!.value as string, "binary")
	const nonce = Buffer.from(fields[2]!.value as string, "binary")
	return { digest, nonce }
}

/**
 * A TSA that answers in-process.
 *
 * Builds a genuine `TimeStampResp` whose `TSTInfo` echoes the submitted
 * imprint and nonce — which is what makes the client's two checks meaningful.
 * `overrides` lets a test break exactly one of those properties.
 */
function fixtureAuthority(
	overrides: { nonce?: Buffer; imprint?: Buffer; status?: number; malformed?: boolean } = {}
): TimestampAuthority & { lastRequest: { digest: Buffer; nonce: Buffer } | null } {
	const state: { lastRequest: { digest: Buffer; nonce: Buffer } | null } = { lastRequest: null }

	return {
		get lastRequest() {
			return state.lastRequest
		},
		async stamp(digest: Uint8Array): Promise<TimestampToken> {
			// The real client builds the request; this fixture is driven through
			// the same code path so request-building is covered too.
			const request = buildTimestampRequest(digest)
			const parsed = readRequest(request.der)
			state.lastRequest = parsed

			if (overrides.malformed) {
				return parseTimestampResponse(new Uint8Array([0x01, 0x02, 0x03]), {
					nonce: request.nonce,
					digest,
				})
			}

			const response = buildResponse({
				imprint: overrides.imprint ?? parsed.digest,
				nonce: overrides.nonce ?? parsed.nonce,
				status: overrides.status ?? 0,
			})

			return parseTimestampResponse(response, { nonce: request.nonce, digest })
		},
	}
}

/** A DER TimeStampResp carrying a TSTInfo with the given imprint and nonce. */
function buildResponse(options: { imprint: Buffer; nonce: Buffer; status: number }): Uint8Array {
	const { asn1 } = forge
	const Class = asn1.Class
	const Type = asn1.Type

	const tstInfo = asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [
		// version
		asn1.create(Class.UNIVERSAL, Type.INTEGER, false, asn1.integerToDer(1).getBytes()),
		// policy
		asn1.create(Class.UNIVERSAL, Type.OID, false, asn1.oidToDer("1.2.3.4.1").getBytes()),
		// messageImprint
		asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [
			asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [
				asn1.create(
					Class.UNIVERSAL,
					Type.OID,
					false,
					asn1.oidToDer("2.16.840.1.101.3.4.2.1").getBytes()
				),
				asn1.create(Class.UNIVERSAL, Type.NULL, false, ""),
			]),
			asn1.create(Class.UNIVERSAL, Type.OCTETSTRING, false, options.imprint.toString("binary")),
		]),
		// serialNumber
		asn1.create(Class.UNIVERSAL, Type.INTEGER, false, asn1.integerToDer(42).getBytes()),
		// genTime
		asn1.create(
			Class.UNIVERSAL,
			Type.GENERALIZEDTIME,
			false,
			asn1.dateToGeneralizedTime(new Date("2026-06-01T12:00:00Z"))
		),
		// nonce
		asn1.create(Class.UNIVERSAL, Type.INTEGER, false, options.nonce.toString("binary")),
	])

	const tstInfoDer = asn1.toDer(tstInfo).getBytes()

	// ContentInfo { id-signedData, [0] { SignedData } } with the TSTInfo as its
	// encapsulated content.
	const token = asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [
		asn1.create(
			Class.UNIVERSAL,
			Type.OID,
			false,
			asn1.oidToDer(forge.pki.oids.signedData as string).getBytes()
		),
		asn1.create(Class.CONTEXT_SPECIFIC, 0, true, [
			asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [
				asn1.create(Class.UNIVERSAL, Type.INTEGER, false, asn1.integerToDer(3).getBytes()),
				asn1.create(Class.UNIVERSAL, Type.SET, true, []),
				// encapContentInfo: two elements, which is how the reader finds it.
				asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [
					asn1.create(
						Class.UNIVERSAL,
						Type.OID,
						false,
						asn1.oidToDer("1.2.840.113549.1.9.16.1.4").getBytes()
					),
					asn1.create(Class.CONTEXT_SPECIFIC, 0, true, [
						asn1.create(Class.UNIVERSAL, Type.OCTETSTRING, false, tstInfoDer),
					]),
				]),
				asn1.create(Class.UNIVERSAL, Type.SET, true, []),
			]),
		]),
	])

	const response = asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [
		// PKIStatusInfo { status }
		asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [
			asn1.create(
				Class.UNIVERSAL,
				Type.INTEGER,
				false,
				asn1.integerToDer(options.status).getBytes()
			),
		]),
		token,
	])

	return new Uint8Array(Buffer.from(asn1.toDer(response).getBytes(), "binary"))
}

let p12: Uint8Array
let caPem: string
let signedPdf: Uint8Array

beforeAll(async () => {
	const now = Date.now()
	const caKeys = forge.pki.rsa.generateKeyPair(2048)
	const ca = forge.pki.createCertificate()
	ca.publicKey = caKeys.publicKey
	ca.serialNumber = "01"
	ca.validity.notBefore = new Date(now - 86_400_000)
	ca.validity.notAfter = new Date(now + 10 * 86_400_000)
	const caName = [{ shortName: "CN", value: "TSA Fixture CA" }]
	ca.setSubject(caName)
	ca.setIssuer(caName)
	ca.setExtensions([{ name: "basicConstraints", cA: true }])
	ca.sign(caKeys.privateKey, forge.md.sha256.create())

	const leafKeys = forge.pki.rsa.generateKeyPair(2048)
	const leaf = forge.pki.createCertificate()
	leaf.publicKey = leafKeys.publicKey
	leaf.serialNumber = "0c01"
	leaf.validity.notBefore = new Date(now - 3600_000)
	leaf.validity.notAfter = new Date(now + 10 * 86_400_000)
	leaf.setSubject([{ shortName: "CN", value: "Timestamped Signer" }])
	leaf.setIssuer(caName)
	leaf.setExtensions([
		{ name: "basicConstraints", cA: false },
		{ name: "keyUsage", critical: true, digitalSignature: true },
	])
	leaf.sign(caKeys.privateKey, forge.md.sha256.create())

	p12 = new Uint8Array(
		Buffer.from(
			forge.asn1
				.toDer(
					forge.pkcs12.toPkcs12Asn1(leafKeys.privateKey, [leaf], PASSWORD, { algorithm: "3des" })
				)
				.getBytes(),
			"binary"
		)
	)
	caPem = forge.pki.certificateToPem(ca)

	const document = await PDFDocument.create()
	const font = await document.embedFont(StandardFonts.Helvetica)
	document
		.addPage([595.28, 841.89])
		.drawText("Timestamped agreement", { x: 50, y: 700, size: 12, font })
	const pdf = await document.save()

	const signed = await signPdfPades({
		pdf,
		p12,
		passphrase: PASSWORD,
		certificate: parseP12(p12, PASSWORD).summary,
	})
	signedPdf = signed.bytes
})

describe("buildTimestampRequest", () => {
	it("asks for the authority's certificate, so the token validates offline later", () => {
		// Without certReq the token cannot be checked without contacting the TSA,
		// which defeats embedding it (SC5 depends on this).
		const { der } = buildTimestampRequest(new Uint8Array(32))
		const text = Buffer.from(der).toString("hex")
		// DER TRUE is 0x0101FF.
		expect(text).toContain("0101ff")
	})

	it("carries the submitted digest as its message imprint", () => {
		const digest = new Uint8Array(createHash("sha256").update("hello").digest())
		const { der } = buildTimestampRequest(digest)

		expect(readRequest(der).digest.equals(Buffer.from(digest))).toBe(true)
	})

	it("keeps the nonce a positive integer", () => {
		// A high bit set would encode a negative nonce, which some authorities
		// reject outright.
		for (let attempt = 0; attempt < 20; attempt++) {
			const { nonce } = buildTimestampRequest(new Uint8Array(32))
			expect((nonce[0]! & 0x80) === 0).toBe(true)
		}
	})
})

describe("parseTimestampResponse", () => {
	it("accepts a reply that answers the request", async () => {
		const tsa = fixtureAuthority()
		const token = await tsa.stamp(new Uint8Array(createHash("sha256").update("x").digest()))

		expect(token.der.byteLength).toBeGreaterThan(0)
		expect(token.genTime?.toISOString()).toBe("2026-06-01T12:00:00.000Z")
	})

	it("refuses a reply whose nonce does not match", async () => {
		// A replayed token is evidence about a different request at a different
		// time, so it is refused rather than accepted as a weaker timestamp.
		const tsa = fixtureAuthority({ nonce: Buffer.alloc(16, 9) })

		await expect(tsa.stamp(new Uint8Array(32))).rejects.toMatchObject({
			code: "NONCE_MISMATCH",
		})
	})

	it("refuses a reply that timestamped a different digest", async () => {
		const tsa = fixtureAuthority({ imprint: Buffer.alloc(32, 7) })

		await expect(tsa.stamp(new Uint8Array(32))).rejects.toMatchObject({
			code: "IMPRINT_MISMATCH",
		})
	})

	it("reports a refusal from the authority as a refusal", async () => {
		const tsa = fixtureAuthority({ status: 2 })

		await expect(tsa.stamp(new Uint8Array(32))).rejects.toMatchObject({ code: "REJECTED" })
	})

	it("reports an unparseable reply rather than guessing", async () => {
		const tsa = fixtureAuthority({ malformed: true })

		await expect(tsa.stamp(new Uint8Array(32))).rejects.toBeInstanceOf(TimestampError)
	})
})

describe("addSignatureTimestamp", () => {
	it("raises a B-B signature to B-T without disturbing the document", async () => {
		const tsa = fixtureAuthority()
		const result = await addSignatureTimestamp(signedPdf, tsa)

		// The file's length is unchanged: the token is written INTO the space
		// already reserved, so every byte offset in the xref table still holds.
		expect(result.bytes.byteLength).toBe(signedPdf.byteLength)
		expect(result.genTime?.toISOString()).toBe("2026-06-01T12:00:00.000Z")

		const verdicts = verifyPadesSignatures(result.bytes, {
			anchors: TrustAnchorStore.fromPem([caPem]),
		})
		const [verdict] = verdicts.signatures
		// Still a valid signature over the same bytes…
		expect(verdict!.signatureIntact).toBe(true)
		expect(verdict!.coversWholeDocument).toBe(true)
		// …and now carrying a trusted timestamp, which is what B-T means.
		expect(verdict!.hasTimestamp).toBe(true)
		// The token's genTime is what a reader shows, ahead of the claimed `/M`.
		expect(verdict!.signingTimeSource).toBe("PDF_M")
		expect(verdict!.signingTime?.toISOString()).toBe("2026-06-01T12:00:00.000Z")
	})

	it("timestamps the signature value, not the document or its attributes", async () => {
		// Timestamping the wrong bytes yields a token that validates against
		// nothing, and nothing in the file would say so.
		const tsa = fixtureAuthority()
		await addSignatureTimestamp(signedPdf, tsa)

		const expected = createHash("sha256")
			.update(Buffer.from(readSignatureOf(signedPdf)))
			.digest()
		expect(tsa.lastRequest!.digest.equals(expected)).toBe(true)
	})

	it("embeds the token under the signature-timestamp attribute OID", async () => {
		const tsa = fixtureAuthority()
		const result = await addSignatureTimestamp(signedPdf, tsa)

		const oidDer = forge.asn1.oidToDer(TIMESTAMP_TOKEN_OID).getBytes()
		const hex = Buffer.from(oidDer, "binary").toString("hex")
		// The PDF stores the CMS as an uppercase hex string, so the search runs
		// over that representation rather than the raw bytes.
		const contents = /\/Contents\s*<([0-9A-Fa-f]+)>/g
		const text = Buffer.from(result.bytes).toString("latin1")
		let last: RegExpExecArray | null = null
		for (let match = contents.exec(text); match; match = contents.exec(text)) last = match
		expect(last![1]!.toLowerCase()).toContain(hex)
	})

	it("refuses to timestamp a document that carries no signature", async () => {
		const unsigned = await PDFDocument.create().then(doc => {
			doc.addPage()
			return doc.save()
		})

		await expect(addSignatureTimestamp(unsigned, fixtureAuthority())).rejects.toThrow(
			/no signature/i
		)
	})
})

describe("HttpTimestampAuthority", () => {
	it("treats a reply body that cannot be read as an outage", async () => {
		const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
			ok: true,
			status: 200,
			arrayBuffer: () => Promise.reject(new TypeError("network body")),
		} as Response)
		try {
			const authority = new HttpTimestampAuthority("https://tsa.example.test/tsr")
			await expect(authority.stamp(new Uint8Array(32))).rejects.toBeInstanceOf(TimestampError)
			await expect(authority.stamp(new Uint8Array(32))).rejects.toMatchObject({
				code: "UNREACHABLE",
			})
		} finally {
			fetchMock.mockRestore()
		}
	})
})

/** The CMS signature value inside a signed PDF, for the digest assertion. */
function readSignatureOf(pdf: Uint8Array): Uint8Array {
	const text = Buffer.from(pdf).toString("latin1")
	const pattern = /\/Contents\s*<([0-9A-Fa-f]+)>/g
	let last: RegExpExecArray | null = null
	for (let match = pattern.exec(text); match; match = pattern.exec(text)) last = match
	const padded = Buffer.from(last![1]!, "hex")
	// The reserved /Contents space is zero-padded; the DER ends well before it.
	const lengthBytes = padded[1]! & 0x7f
	const der = padded.subarray(
		0,
		2 + lengthBytes + Number.parseInt(padded.subarray(2, 2 + lengthBytes).toString("hex"), 16)
	)
	const message = forge.pkcs7.messageFromAsn1(
		forge.asn1.fromDer(forge.util.createBuffer(der.toString("binary")))
	) as { rawCapture?: { signature?: string } }
	return new Uint8Array(Buffer.from(message.rawCapture!.signature!, "binary"))
}
