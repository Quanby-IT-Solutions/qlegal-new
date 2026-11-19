/**
 * The archiver that drives a signed PDF from B-B to B-LTA.
 *
 * Two properties matter more than the rest, and both are checked by re-reading
 * the finished document rather than by trusting the writer:
 *
 *  - the reported level is what actually happened, not what was configured;
 *  - archiving never breaks the signatures it is archiving, including when
 *    there are two of them.
 */

import forge from "node-forge"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { beforeAll, describe, expect, it } from "vitest"

import { certificatePemToDer } from "./dss.js"
import { PadesArchiver, validationMaterialFrom } from "./ltv.js"
import { parseP12 } from "./parse-p12.js"
import { signPdfPades } from "./sign-pades.js"
import { TimestampError, type TimestampAuthority, type TimestampToken } from "./timestamp.js"
import { TrustAnchorStore } from "./trust-anchors.js"
import { verifyPadesSignatures } from "./verify-pades.js"

const PASSWORD = "ltv-fixture-1"

let caPem: string
let leafPem: string
let sealPem: string
let p12: Uint8Array
let sealP12: Uint8Array
let unsignedPdf: Uint8Array

/**
 * A token that is real DER but not a real timestamp.
 *
 * It has to parse as ASN.1: a signature timestamp is embedded INTO the
 * signature's CMS as an unsigned attribute, so the writer walks the token's
 * structure. A plain string gets as far as the document timestamp — which only
 * writes hex — and no further.
 */
function fixtureTokenDer(label: string, padTo = 0): Uint8Array {
	const asn1 = forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SEQUENCE, true, [
		forge.asn1.create(
			forge.asn1.Class.UNIVERSAL,
			forge.asn1.Type.OID,
			false,
			// id-ct-TSTInfo, the content type a real token carries.
			forge.asn1.oidToDer("1.2.840.113549.1.9.16.1.4").getBytes()
		),
		forge.asn1.create(
			forge.asn1.Class.UNIVERSAL,
			forge.asn1.Type.OCTETSTRING,
			false,
			label.padEnd(padTo, ".")
		),
	])
	return new Uint8Array(Buffer.from(forge.asn1.toDer(asn1).getBytes(), "binary"))
}

/** A TSA that answers every request, counting how many it got. */
function workingAuthority(): TimestampAuthority & { calls: number } {
	const state = { calls: 0 }
	return {
		get calls() {
			return state.calls
		},
		async stamp(): Promise<TimestampToken> {
			state.calls += 1
			return {
				der: fixtureTokenDer("archiver-token"),
				genTime: new Date("2026-08-01T10:00:00Z"),
			}
		},
	}
}

/** A TSA that is down, counting how many times it was asked anyway. */
function downAuthority(): TimestampAuthority & { calls: number } {
	const state = { calls: 0 }
	return {
		get calls() {
			return state.calls
		},
		stamp(): Promise<TimestampToken> {
			state.calls += 1
			return Promise.reject(
				new TimestampError("UNREACHABLE", "The timestamp authority could not be reached.")
			)
		},
	}
}

function certificate(commonName: string, serial: string, caKeys: forge.pki.rsa.KeyPair) {
	const now = Date.now()
	const keys = forge.pki.rsa.generateKeyPair(2048)
	const cert = forge.pki.createCertificate()
	cert.publicKey = keys.publicKey
	cert.serialNumber = serial
	cert.validity.notBefore = new Date(now - 3600_000)
	cert.validity.notAfter = new Date(now + 10 * 86_400_000)
	cert.setSubject([{ shortName: "CN", value: commonName }])
	cert.setIssuer([{ shortName: "CN", value: "LTV Fixture CA" }])
	cert.setExtensions([
		{ name: "basicConstraints", cA: false },
		{ name: "keyUsage", critical: true, digitalSignature: true, nonRepudiation: true },
	])
	cert.sign(caKeys.privateKey, forge.md.sha256.create())
	const bytes = new Uint8Array(
		Buffer.from(
			forge.asn1
				.toDer(forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], PASSWORD, { algorithm: "3des" }))
				.getBytes(),
			"binary"
		)
	)
	return { pem: forge.pki.certificateToPem(cert), p12: bytes }
}

beforeAll(async () => {
	const now = Date.now()
	const caKeys = forge.pki.rsa.generateKeyPair(2048)
	const ca = forge.pki.createCertificate()
	ca.publicKey = caKeys.publicKey
	ca.serialNumber = "01"
	ca.validity.notBefore = new Date(now - 86_400_000)
	ca.validity.notAfter = new Date(now + 20 * 86_400_000)
	const caName = [{ shortName: "CN", value: "LTV Fixture CA" }]
	ca.setSubject(caName)
	ca.setIssuer(caName)
	ca.setExtensions([{ name: "basicConstraints", cA: true }])
	ca.sign(caKeys.privateKey, forge.md.sha256.create())
	caPem = forge.pki.certificateToPem(ca)

	const enp = certificate("Fixture ENP", "0aa1", caKeys)
	const seal = certificate("Fixture Organization Seal", "0aa2", caKeys)
	leafPem = enp.pem
	p12 = enp.p12
	sealPem = seal.pem
	sealP12 = seal.p12

	const document = await PDFDocument.create()
	const font = await document.embedFont(StandardFonts.Helvetica)
	document
		.addPage([595.28, 841.89])
		.drawText("Notarized instrument", { x: 50, y: 700, size: 12, font })
	unsignedPdf = await document.save()
})

/** One signature, as the ENP applies it. */
async function signOnce(pdf: Uint8Array): Promise<Uint8Array> {
	const signed = await signPdfPades({
		pdf,
		p12,
		passphrase: PASSWORD,
		certificate: parseP12(p12, PASSWORD).summary,
	})
	return signed.bytes
}

/** The platform seal over an already-signed package. */
async function sealOver(pdf: Uint8Array): Promise<Uint8Array> {
	const signed = await signPdfPades({
		pdf,
		p12: sealP12,
		passphrase: PASSWORD,
		certificate: parseP12(sealP12, PASSWORD).summary,
	})
	return signed.bytes
}

const anchors = () => TrustAnchorStore.fromPem([caPem])

describe("PadesArchiver, unconfigured", () => {
	it("is a pass-through that reports B-B", async () => {
		// The shipped default. Nothing about the sealed package may change until a
		// deployment chooses an authority.
		const archiver = new PadesArchiver({ tsa: null, policy: "proceed" })
		const signed = await signOnce(unsignedPdf)

		const stamped = await archiver.timestampSignature(signed)
		const archived = await archiver.archive(stamped, { certificatePems: [leafPem, caPem] })

		expect(Buffer.from(archived)).toEqual(Buffer.from(signed))
		expect(archiver.level).toBe("B-B")
		expect(archiver.enabled).toBe(false)
		expect(archiver.notes).toEqual([])
	})
})

describe("PadesArchiver, the full path", () => {
	it("reaches B-LTA and leaves both signatures verifiable", async () => {
		// The property the whole exercise exists for: a two-signature notarial
		// package that is archived must still verify as two good signatures.
		const tsa = workingAuthority()
		const archiver = new PadesArchiver({
			tsa,
			policy: "proceed",
			crls: [new Uint8Array(Buffer.from("fixture-crl"))],
		})

		const enpTimestamped = await archiver.timestampSignature(await signOnce(unsignedPdf))
		const sealed = await archiver.timestampSignature(await sealOver(enpTimestamped))
		const archived = await archiver.archive(sealed, {
			certificatePems: [leafPem, caPem, sealPem, caPem],
		})

		expect(archiver.level).toBe("B-LTA")
		expect(archiver.notes).toEqual([])
		// Two signature timestamps plus the document timestamp.
		expect(tsa.calls).toBe(3)

		const result = verifyPadesSignatures(archived, { anchors: anchors() })
		const signers = result.signatures.filter(entry => !entry.isDocumentTimestamp)
		expect(signers).toHaveLength(2)
		for (const signer of signers) {
			expect(signer.signatureIntact).toBe(true)
			expect(signer.chainTrusted).toBe(true)
			expect(signer.hasTimestamp).toBe(true)
		}
	})

	it("reports the archival revision as validation data, not a content change", async () => {
		// Without this a freshly archived document accuses itself of tampering.
		//
		// Judged on the LAST signature: everything appended after it is archival.
		// The ENP's own later revision legitimately contains the platform seal, a
		// real signature, so `false` there is the correct answer and not the one
		// this guards.
		const archiver = new PadesArchiver({ tsa: workingAuthority(), policy: "proceed" })
		const enpTimestamped = await archiver.timestampSignature(await signOnce(unsignedPdf))
		const sealed = await archiver.timestampSignature(await sealOver(enpTimestamped))
		const archived = await archiver.archive(sealed, { certificatePems: [leafPem, caPem] })

		const result = verifyPadesSignatures(archived, { anchors: anchors() })
		const signers = result.signatures.filter(entry => !entry.isDocumentTimestamp)
		const seal = signers[signers.length - 1]!

		expect(seal.coversWholeDocument).toBe(false)
		expect(seal.laterRevisionIsValidationDataOnly).toBe(true)
	})

	it("calls the seal's later revision a content change when it really is one", async () => {
		// The counterpart: the mechanism must still catch a revision that is not
		// validation data, or it would wave through the incremental-update attack.
		const archiver = new PadesArchiver({ tsa: workingAuthority(), policy: "proceed" })
		const signed = await archiver.timestampSignature(await signOnce(unsignedPdf))
		const archived = await archiver.archive(signed, { certificatePems: [leafPem, caPem] })
		// A second signature appended after archiving is a genuine later revision.
		const resigned = await sealOver(archived)

		const result = verifyPadesSignatures(resigned, { anchors: anchors() })
		const [enp] = result.signatures

		expect(enp!.laterRevisionIsValidationDataOnly).toBe(false)
	})

	it("verifies the document timestamp against the bytes it covers", async () => {
		// A DocTimeStamp's CMS digests its own TSTInfo, so verifying it as a
		// detached signature would always fail. The imprint is the real question.
		const archiver = new PadesArchiver({ tsa: workingAuthority(), policy: "proceed" })
		const signed = await archiver.timestampSignature(await signOnce(unsignedPdf))
		const archived = await archiver.archive(signed, { certificatePems: [leafPem, caPem] })

		const result = verifyPadesSignatures(archived, { anchors: anchors() })
		const timestamp = result.signatures.find(entry => entry.isDocumentTimestamp)

		expect(timestamp).toBeDefined()
		expect(timestamp!.hasTimestamp).toBe(true)
		// The fixture token carries no real TSTInfo, so its imprint cannot match.
		// The point is that it is JUDGED as a timestamp and says so, rather than
		// being reported as somebody's broken or unreadable signature.
		expect(timestamp!.failureReason).toBe(
			"The document timestamp does not cover the bytes it sits in."
		)
	})

	it("embeds the chain and the CRL where a reader looks for them", async () => {
		const archiver = new PadesArchiver({
			tsa: workingAuthority(),
			policy: "proceed",
			crls: [new Uint8Array(Buffer.from("fixture-crl-bytes"))],
		})
		const signed = await archiver.timestampSignature(await signOnce(unsignedPdf))
		const archived = await archiver.archive(signed, { certificatePems: [leafPem, caPem] })
		const text = Buffer.from(archived).toString("latin1")

		expect(text).toContain("/DSS")
		expect(text).toContain("/Certs")
		expect(text).toContain("/CRLs")
		expect(text).toContain("fixture-crl-bytes")
	})
})

describe("PadesArchiver, when the authority is down", () => {
	it("keeps the notarial act and reports B-B under the proceed policy", async () => {
		// The act is already performed by the time a timestamp is attempted.
		// Voiding it because a third party is unreachable serves nobody — but the
		// level must not claim otherwise.
		const tsa = downAuthority()
		const archiver = new PadesArchiver({ tsa, policy: "proceed" })
		const signed = await signOnce(unsignedPdf)

		const stamped = await archiver.timestampSignature(signed)

		expect(Buffer.from(stamped)).toEqual(Buffer.from(signed))
		expect(archiver.level).toBe("B-B")
		expect(archiver.notes.join("\n")).toContain("Reached PAdES B-B.")
		expect(archiver.notes.join("\n")).toContain("signature timestamp")
		expect(archiver.notes.join("\n")).toContain("UNREACHABLE")
	})

	it("stops asking after the first failure", async () => {
		// Each attempt costs a full network timeout while the signing transaction
		// holds the ceremony lock, and the second answer would be the first again.
		const tsa = downAuthority()
		const archiver = new PadesArchiver({ tsa, policy: "proceed" })

		const first = await archiver.timestampSignature(await signOnce(unsignedPdf))
		await archiver.timestampSignature(first)
		await archiver.archive(first, { certificatePems: [leafPem, caPem] })

		expect(tsa.calls).toBe(1)
	})

	it("still embeds the validation store, which needs no authority", async () => {
		// The chain and the CRL are useful offline on their own. They just do not
		// raise the level.
		const archiver = new PadesArchiver({
			tsa: downAuthority(),
			policy: "proceed",
			crls: [new Uint8Array(Buffer.from("fixture-crl"))],
		})
		const signed = await archiver.timestampSignature(await signOnce(unsignedPdf))
		const archived = await archiver.archive(signed, { certificatePems: [leafPem, caPem] })

		expect(Buffer.from(archived).toString("latin1")).toContain("/DSS")
		expect(archiver.level).toBe("B-B")
	})

	it("refuses the seal when the timestamp authority is down and the policy is refuse", async () => {
		const archiver = new PadesArchiver({ tsa: downAuthority(), policy: "refuse" })
		const signed = await signOnce(unsignedPdf)

		await expect(archiver.timestampSignature(signed)).rejects.toBeInstanceOf(TimestampError)
	})

	it("degrades when the timestamp step throws something other than a timestamp error", async () => {
		// node-forge and the CMS rewriter throw TypeError, not TimestampError.
		// That used to escape handle() and become SEAL_FAILED.
		const archiver = new PadesArchiver({
			tsa: {
				stamp() {
					return Promise.reject(
						new TypeError("Cannot read properties of undefined (reading 'push')")
					)
				},
			},
			policy: "proceed",
		})
		const signed = await signOnce(unsignedPdf)

		const stamped = await archiver.timestampSignature(signed)

		expect(Buffer.from(stamped)).toEqual(Buffer.from(signed))
		expect(archiver.level).toBe("B-B")
		const notes = archiver.notes.join("\n")
		expect(notes).toContain("Reached PAdES B-B.")
		expect(notes).toContain("signature timestamp")
		expect(notes).toContain("TypeError")
		expect(notes).not.toContain("reading 'push'")
		expect(notes).not.toContain("undefined")
	})

	it("redacts an allowlisted timestamp error and omits a foreign message", async () => {
		const allowlisted = new PadesArchiver({
			tsa: {
				stamp() {
					return Promise.reject(new TimestampError("UNREACHABLE", '{"passphrase": "a b c"}'))
				},
			},
			policy: "proceed",
		})
		await allowlisted.timestampSignature(await signOnce(unsignedPdf))
		const kept = allowlisted.notes.join("\n")
		expect(kept).toContain("passphrase=[redacted]")
		expect(kept).not.toContain("a b c")

		const foreign = new PadesArchiver({
			tsa: {
				stamp() {
					return Promise.reject(new Error("password=hunter2 TIN 123-456-789"))
				},
			},
			policy: "proceed",
		})
		await foreign.timestampSignature(await signOnce(unsignedPdf))
		const notes = foreign.notes.join("\n")
		expect(notes).toContain("Error")
		expect(notes).not.toContain("hunter2")
		expect(notes).not.toContain("123-456-789")
		expect(notes).not.toContain("password=")
	})

	it("drops a document-timestamp failure to B-LT under proceed and keeps the signed bytes", async () => {
		let calls = 0
		const archiver = new PadesArchiver({
			tsa: {
				async stamp() {
					calls += 1
					if (calls > 1) throw new TypeError("catalog rewrite blew up")
					return { der: fixtureTokenDer("ok"), genTime: new Date("2026-08-01T10:00:00Z") }
				},
			},
			policy: "proceed",
		})
		const signed = await archiver.timestampSignature(await signOnce(unsignedPdf))
		const archived = await archiver.archive(signed, { certificatePems: [leafPem, caPem] })

		expect(archiver.level).toBe("B-LT")
		expect(Buffer.from(archived).length).toBeGreaterThan(signed.length)
		const notes = archiver.notes.join("\n")
		expect(notes).toContain("Reached PAdES B-LT.")
		expect(notes).toContain("document timestamp")
		expect(notes).toContain("TypeError")
		expect(notes).not.toContain("catalog rewrite blew up")
	})

	it("refuses the seal when the document timestamp fails and the policy is refuse", async () => {
		let calls = 0
		const archiver = new PadesArchiver({
			tsa: {
				async stamp() {
					calls += 1
					if (calls > 1) throw new TypeError("catalog rewrite blew up")
					return { der: fixtureTokenDer("ok"), genTime: new Date("2026-08-01T10:00:00Z") }
				},
			},
			policy: "refuse",
		})
		const signed = await archiver.timestampSignature(await signOnce(unsignedPdf))

		await expect(archiver.archive(signed, { certificatePems: [leafPem, caPem] })).rejects.toThrow(
			/catalog rewrite blew up/
		)
	})

	it("refuses the seal when the CRL step failed and the policy is refuse", async () => {
		const archiver = new PadesArchiver({
			tsa: workingAuthority(),
			policy: "refuse",
			revocationGap: true,
			notes: ["CRL step failed: the list is not available."],
		})

		await expect(archiver.timestampSignature(await signOnce(unsignedPdf))).rejects.toThrow(
			/CRL step failed/
		)
	})

	it("does not claim B-LT when the CRL step failed", async () => {
		const archiver = new PadesArchiver({
			tsa: workingAuthority(),
			policy: "proceed",
			revocationGap: true,
			notes: ["CRL step failed: the list is not available."],
		})
		const signed = await archiver.timestampSignature(await signOnce(unsignedPdf))
		await archiver.archive(signed, { certificatePems: [leafPem, caPem] })

		expect(archiver.level).toBe("B-T")
		const notes = archiver.notes.join("\n")
		expect(notes).toContain("Reached PAdES B-T.")
		expect(notes).toContain("CRL step failed")
	})
})

describe("PadesArchiver, a partly timestamped package", () => {
	it("drops to B-B when any one signature went unstamped", async () => {
		// A reader validating the untimestamped signature has only a self-asserted
		// clock, which is the state B-T exists to leave behind. Claiming B-T for
		// the package because the OTHER signature got a token would be a lie.
		let calls = 0
		const flaky: TimestampAuthority = {
			async stamp(): Promise<TimestampToken> {
				calls += 1
				// The second token is larger than the 16 KB the placeholder reserved,
				// which is the real structural refusal this path can hit.
				return {
					der: fixtureTokenDer("oversized", calls > 1 ? 20_000 : 0),
					genTime: new Date(),
				}
			},
		}
		const archiver = new PadesArchiver({ tsa: flaky, policy: "proceed" })

		const first = await archiver.timestampSignature(await signOnce(unsignedPdf))
		await archiver.timestampSignature(await sealOver(first))

		expect(archiver.level).toBe("B-B")
		expect(archiver.notes.join(" ")).toContain("MALFORMED")
	})

	it("keeps trying after a structural failure, which says nothing about the authority", async () => {
		let calls = 0
		const tsa: TimestampAuthority = {
			async stamp(): Promise<TimestampToken> {
				calls += 1
				return { der: fixtureTokenDer("recovered"), genTime: new Date() }
			},
		}
		const archiver = new PadesArchiver({ tsa, policy: "proceed" })

		// A document with no signature at all is a structural refusal.
		await archiver.timestampSignature(unsignedPdf)
		await archiver.timestampSignature(await signOnce(unsignedPdf))

		expect(calls).toBe(1)
		expect(archiver.notes.filter(note => note.includes("MALFORMED"))).toHaveLength(1)
		expect(archiver.notes[0]).toContain("Reached PAdES")
	})
})

describe("PadesArchiver, an encrypted package", () => {
	it("timestamps the signatures but adds no incremental update", async () => {
		// A DSS written as plain objects into an encrypted document would be a
		// store no reader can parse: a corrupt file that still looks signed.
		const tsa = workingAuthority()
		const archiver = new PadesArchiver({
			tsa,
			policy: "proceed",
			crls: [new Uint8Array(Buffer.from("fixture-crl"))],
			allowArchive: false,
		})

		const signed = await archiver.timestampSignature(await signOnce(unsignedPdf))
		const archived = await archiver.archive(signed, { certificatePems: [leafPem, caPem] })

		expect(Buffer.from(archived)).toEqual(Buffer.from(signed))
		expect(archiver.level).toBe("B-T")
		expect(archiver.notes.join("\n")).toContain("Reached PAdES B-T.")
		expect(archiver.notes.join("\n")).toContain("encrypted")
		// Only the signature timestamp was requested; no document timestamp.
		expect(tsa.calls).toBe(1)
	})
})

describe("validationMaterialFrom", () => {
	it("de-duplicates the CA the two signing chains share", () => {
		// The ENP leaf and the platform seal come from the same issuing CA, so
		// storing it twice would bloat every archived document for nothing.
		const material = validationMaterialFrom({
			certificatePems: [leafPem, caPem, sealPem, caPem],
		})

		expect(material.certificates).toHaveLength(3)
		const der = material.certificates.map(bytes => Buffer.from(bytes).toString("base64"))
		expect(new Set(der).size).toBe(3)
		expect(der).toContain(Buffer.from(certificatePemToDer(caPem)).toString("base64"))
	})

	it("drops a PEM that will not parse instead of losing the whole store", () => {
		const material = validationMaterialFrom({
			certificatePems: [leafPem, "not a certificate", "", caPem],
		})

		expect(material.certificates).toHaveLength(2)
	})

	it("carries revocation answers through unchanged", () => {
		const crl = new Uint8Array(Buffer.from("crl"))
		const ocsp = new Uint8Array(Buffer.from("ocsp"))
		const material = validationMaterialFrom({
			certificatePems: [leafPem],
			crls: [crl],
			ocspResponses: [ocsp],
		})

		expect(material.crls).toEqual([crl])
		expect(material.ocspResponses).toEqual([ocsp])
	})
})
