/**
 * OCSP and CRL parsing, against DER this suite builds itself.
 *
 * A recorded blob from a real responder would be frozen to one certificate and
 * one moment; constructing the structures here means the parser is exercised
 * against the shapes it must handle — good, revoked, unknown, and a CRL that
 * either lists the serial or does not.
 */

import forge from "node-forge"
import { beforeAll, describe, expect, it } from "vitest"

import { buildOcspRequest, parseCrl, parseOcspResponse, RevocationError } from "./revocation.js"
import { TrustAnchorStore } from "./trust-anchors.js"

const { asn1 } = forge
const Class = asn1.Class
const Type = asn1.Type

let caPem: string
let leafPem: string
let leafSerial: string

beforeAll(() => {
	const now = Date.now()
	const caKeys = forge.pki.rsa.generateKeyPair(2048)
	const ca = forge.pki.createCertificate()
	ca.publicKey = caKeys.publicKey
	ca.serialNumber = "01"
	ca.validity.notBefore = new Date(now - 86_400_000)
	ca.validity.notAfter = new Date(now + 10 * 86_400_000)
	const caName = [{ shortName: "CN", value: "Revocation Fixture CA" }]
	ca.setSubject(caName)
	ca.setIssuer(caName)
	ca.setExtensions([{ name: "basicConstraints", cA: true }])
	ca.sign(caKeys.privateKey, forge.md.sha256.create())

	const leafKeys = forge.pki.rsa.generateKeyPair(2048)
	const leaf = forge.pki.createCertificate()
	leaf.publicKey = leafKeys.publicKey
	leaf.serialNumber = "0dd1"
	leaf.validity.notBefore = new Date(now - 3600_000)
	leaf.validity.notAfter = new Date(now + 10 * 86_400_000)
	leaf.setSubject([{ shortName: "CN", value: "Checked Signer" }])
	leaf.setIssuer(caName)
	leaf.setExtensions([{ name: "basicConstraints", cA: false }])
	leaf.sign(caKeys.privateKey, forge.md.sha256.create())

	caPem = forge.pki.certificateToPem(ca)
	leafPem = forge.pki.certificateToPem(leaf)
	leafSerial = leaf.serialNumber
})

/** A DER OCSPResponse carrying one SingleResponse with the given status. */
function buildOcspResponse(options: {
	status: "good" | "revoked" | "unknown"
	responseStatus?: number
	revokedAt?: Date
	producedAt?: Date
	nextUpdate?: Date
}): Uint8Array {
	const statusChoice =
		options.status === "good"
			? asn1.create(Class.CONTEXT_SPECIFIC, 0, false, "")
			: options.status === "revoked"
				? asn1.create(Class.CONTEXT_SPECIFIC, 1, true, [
						asn1.create(
							Class.UNIVERSAL,
							Type.GENERALIZEDTIME,
							false,
							asn1.dateToGeneralizedTime(options.revokedAt ?? new Date("2026-05-01T00:00:00Z"))
						),
					])
				: asn1.create(Class.CONTEXT_SPECIFIC, 2, false, "")

	const singleResponse = asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [
		// certID — not re-checked by the parser, which answers about the single
		// certificate it asked about.
		asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, []),
		statusChoice,
		// thisUpdate
		asn1.create(
			Class.UNIVERSAL,
			Type.GENERALIZEDTIME,
			false,
			asn1.dateToGeneralizedTime(new Date("2026-06-01T00:00:00Z"))
		),
		// nextUpdate [0] EXPLICIT
		asn1.create(Class.CONTEXT_SPECIFIC, 0, true, [
			asn1.create(
				Class.UNIVERSAL,
				Type.GENERALIZEDTIME,
				false,
				asn1.dateToGeneralizedTime(options.nextUpdate ?? new Date("2026-06-02T00:00:00Z"))
			),
		]),
	])

	const tbsResponseData = asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [
		// responderID
		asn1.create(Class.CONTEXT_SPECIFIC, 1, true, []),
		// producedAt
		asn1.create(
			Class.UNIVERSAL,
			Type.GENERALIZEDTIME,
			false,
			asn1.dateToGeneralizedTime(options.producedAt ?? new Date("2026-06-01T06:00:00Z"))
		),
		// responses
		asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [singleResponse]),
	])

	const basic = asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [
		tbsResponseData,
		asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, []),
		asn1.create(Class.UNIVERSAL, Type.BITSTRING, false, "\\u0000"),
	])

	const response = asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [
		asn1.create(
			Class.UNIVERSAL,
			Type.ENUMERATED,
			false,
			String.fromCharCode(options.responseStatus ?? 0)
		),
		asn1.create(Class.CONTEXT_SPECIFIC, 0, true, [
			asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [
				asn1.create(
					Class.UNIVERSAL,
					Type.OID,
					false,
					asn1.oidToDer("1.3.6.1.5.5.7.48.1.1").getBytes()
				),
				asn1.create(Class.UNIVERSAL, Type.OCTETSTRING, false, asn1.toDer(basic).getBytes()),
			]),
		]),
	])

	return new Uint8Array(Buffer.from(asn1.toDer(response).getBytes(), "binary"))
}

/** A DER CRL listing the given serials as revoked. */
function buildCrl(revokedSerials: string[]): Uint8Array {
	const entries = revokedSerials.map(serial =>
		asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [
			asn1.create(Class.UNIVERSAL, Type.INTEGER, false, forge.util.hexToBytes(serial)),
			asn1.create(
				Class.UNIVERSAL,
				Type.UTCTIME,
				false,
				asn1.dateToUtcTime(new Date("2026-05-15T00:00:00Z"))
			),
		])
	)

	const tbs = asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [
		asn1.create(Class.UNIVERSAL, Type.INTEGER, false, asn1.integerToDer(1).getBytes()),
		asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, []),
		asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, []),
		asn1.create(
			Class.UNIVERSAL,
			Type.UTCTIME,
			false,
			asn1.dateToUtcTime(new Date("2026-06-01T00:00:00Z"))
		),
		asn1.create(
			Class.UNIVERSAL,
			Type.UTCTIME,
			false,
			asn1.dateToUtcTime(new Date("2026-06-08T00:00:00Z"))
		),
		...(entries.length > 0 ? [asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, entries)] : []),
	])

	const crl = asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, [
		tbs,
		asn1.create(Class.UNIVERSAL, Type.SEQUENCE, true, []),
		asn1.create(Class.UNIVERSAL, Type.BITSTRING, false, "\\u0000"),
	])

	return new Uint8Array(Buffer.from(asn1.toDer(crl).getBytes(), "binary"))
}

describe("buildOcspRequest", () => {
	it("identifies the certificate by its issuer's hashes and its serial", () => {
		// A CertID never carries the certificate itself, which is exactly why the
		// issuer is required — and why a check is impossible without it.
		const der = buildOcspRequest(leafPem, caPem)
		const parsed = asn1.fromDer(forge.util.createBuffer(Buffer.from(der).toString("binary")))
		const tbs = (parsed.value as forge.asn1.Asn1[])[0]
		const requestList = ((tbs!.value as forge.asn1.Asn1[])[0]!.value as forge.asn1.Asn1[])[0]
		const certId = (requestList!.value as forge.asn1.Asn1[])[0]
		const fields = certId!.value as forge.asn1.Asn1[]

		// hashAlgorithm, issuerNameHash, issuerKeyHash, serialNumber
		expect(fields).toHaveLength(4)
		expect((fields[1]!.value as string).length).toBe(20) // SHA-1
		expect((fields[2]!.value as string).length).toBe(20)
		expect(forge.util.bytesToHex(fields[3]!.value as string)).toContain(leafSerial)
	})

	it("uses SHA-1 for the CertID hashes, as RFC 6960 requires", () => {
		// Not a security choice: responders reject anything else here.
		const der = buildOcspRequest(leafPem, caPem)
		expect(Buffer.from(der).toString("hex")).toContain(
			Buffer.from(asn1.oidToDer("1.3.14.3.2.26").getBytes(), "binary").toString("hex")
		)
	})
})

describe("parseOcspResponse", () => {
	it("reads a GOOD verdict with its validity window", () => {
		const parsed = parseOcspResponse(buildOcspResponse({ status: "good" }))

		expect(parsed.status).toBe("GOOD")
		expect(parsed.producedAt?.toISOString()).toBe("2026-06-01T06:00:00.000Z")
		expect(parsed.nextUpdate?.toISOString()).toBe("2026-06-02T00:00:00.000Z")
		expect(parsed.revokedAt).toBeNull()
	})

	it("reads a REVOKED verdict with the date it was revoked", () => {
		const parsed = parseOcspResponse(
			buildOcspResponse({ status: "revoked", revokedAt: new Date("2026-05-01T00:00:00Z") })
		)

		expect(parsed.status).toBe("REVOKED")
		expect(parsed.revokedAt?.toISOString()).toBe("2026-05-01T00:00:00.000Z")
	})

	it("treats UNKNOWN as its own answer, never as a pass", () => {
		// A responder that does not recognise a certificate said something, and
		// collapsing that into GOOD is how a revoked-but-unlisted certificate
		// signs successfully.
		const parsed = parseOcspResponse(buildOcspResponse({ status: "unknown" }))

		expect(parsed.status).toBe("UNKNOWN")
	})

	it("refuses a response the responder itself rejected", () => {
		// OCSPResponseStatus ≠ 0 means there is no verdict to read.
		expect(() =>
			parseOcspResponse(buildOcspResponse({ status: "good", responseStatus: 6 }))
		).toThrow(RevocationError)
	})

	it("refuses bytes that are not DER", () => {
		expect(() => parseOcspResponse(new Uint8Array([1, 2, 3]))).toThrow(/not DER/i)
	})
})

describe("parseCrl", () => {
	it("reports a listed serial as revoked, with its date", () => {
		const parsed = parseCrl(buildCrl([leafSerial]), leafSerial)

		expect(parsed.status).toBe("REVOKED")
		expect(parsed.revokedAt?.toISOString()).toBe("2026-05-15T00:00:00.000Z")
	})

	it("treats absence from the list as not revoked", () => {
		// A CRL says who IS revoked; everyone else is good by omission.
		const parsed = parseCrl(buildCrl(["0999", "0aaa"]), leafSerial)

		expect(parsed.status).toBe("GOOD")
		expect(parsed.revokedAt).toBeNull()
	})

	it("handles an empty CRL", () => {
		const parsed = parseCrl(buildCrl([]), leafSerial)

		expect(parsed.status).toBe("GOOD")
	})

	it("reads the next-update time, so staleness can be judged", () => {
		const parsed = parseCrl(buildCrl([leafSerial]), leafSerial)

		expect(parsed.nextUpdate?.toISOString()).toBe("2026-06-08T00:00:00.000Z")
	})

	it("refuses bytes that are not DER", () => {
		expect(() => parseCrl(new Uint8Array([9, 9, 9]), leafSerial)).toThrow(/not DER/i)
	})
})

describe("TrustAnchorStore.findIssuerPem", () => {
	it("finds the anchor that issued a certificate", () => {
		// OCSP cannot be attempted without the issuer, and a leaf's keystore
		// frequently ships without it.
		const anchors = TrustAnchorStore.fromPem([caPem])

		expect(anchors.findIssuerPem(leafPem)).toContain("BEGIN CERTIFICATE")
	})

	it("answers null when no configured anchor issued it", () => {
		expect(TrustAnchorStore.empty().findIssuerPem(leafPem)).toBeNull()
	})
})
