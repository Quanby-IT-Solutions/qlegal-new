/**
 * Keystore parsing and the usable-for-signing gate.
 *
 * Fixtures are generated in-test with node-forge — a real CA, a real leaf, a
 * real PKCS#12 — so the parser is exercised against actual DER rather than a
 * mock. No real keystore is ever checked in or read by these specs: a signer's
 * p12 is their identity, and a test suite is not a place for one.
 */

import forge from "node-forge"
import { beforeAll, describe, expect, it } from "vitest"

import { withKeystore } from "./keystore-custody.js"
import { MAX_KEYSTORE_BYTES, parseP12 } from "./parse-p12.js"
import { assertUsableForSigning, TrustAnchorStore } from "./trust-anchors.js"
import { CertificateError } from "./types.js"

const PASSWORD = "fixture-pass-1"

type Fixture = {
	p12: Uint8Array
	caPem: string
}

/**
 * A `uniformResourceIdentifier` GeneralName: context tag 6, primitive.
 *
 * Hand-built because forge has no writer for `authorityInfoAccess` or
 * `cRLDistributionPoints` — it only READS them, and only as raw DER, which is
 * exactly why `readRevocationUrls` has to decode rather than scan.
 */
function uriName(value: string): forge.asn1.Asn1 {
	return forge.asn1.create(forge.asn1.Class.CONTEXT_SPECIFIC, 6, false, value)
}

function oidValue(oid: string): forge.asn1.Asn1 {
	return forge.asn1.create(
		forge.asn1.Class.UNIVERSAL,
		forge.asn1.Type.OID,
		false,
		forge.asn1.oidToDer(oid).getBytes()
	)
}

function sequence(children: forge.asn1.Asn1[]): forge.asn1.Asn1 {
	return forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SEQUENCE, true, children)
}

/** AuthorityInfoAccessSyntax carrying OCSP responders and caIssuers pointers. */
function authorityInfoAccessDer(input: { ocsp: string[]; caIssuers: string[] }): string {
	const descriptions = [
		...input.ocsp.map(url => sequence([oidValue("1.3.6.1.5.5.7.48.1"), uriName(url)])),
		...input.caIssuers.map(url => sequence([oidValue("1.3.6.1.5.5.7.48.2"), uriName(url)])),
	]
	return forge.asn1.toDer(sequence(descriptions)).getBytes()
}

/** CRLDistributionPoints, with the two context tags a DistributionPoint nests. */
function crlDistributionPointsDer(urls: string[]): string {
	const points = urls.map(url =>
		sequence([
			forge.asn1.create(forge.asn1.Class.CONTEXT_SPECIFIC, 0, true, [
				forge.asn1.create(forge.asn1.Class.CONTEXT_SPECIFIC, 0, true, [uriName(url)]),
			]),
		])
	)
	return forge.asn1.toDer(sequence(points)).getBytes()
}

/** A self-signed CA, a leaf it issued, and that leaf packaged as a p12. */
function buildFixture(options: {
	notBefore?: Date
	notAfter?: Date
	keyUsage?: { digitalSignature: boolean; nonRepudiation?: boolean }
	includeChain?: boolean
	commonName?: string
	revocation?: { ocsp?: string[]; caIssuers?: string[]; crl?: string[] }
}): Fixture {
	const now = new Date()
	const caKeys = forge.pki.rsa.generateKeyPair(2048)
	const ca = forge.pki.createCertificate()
	ca.publicKey = caKeys.publicKey
	ca.serialNumber = "01"
	ca.validity.notBefore = new Date(now.getTime() - 86_400_000)
	ca.validity.notAfter = new Date(now.getTime() + 10 * 86_400_000)
	const caName = [
		{ shortName: "CN", value: "Fixture Signing CA" },
		{ shortName: "O", value: "Fixture Authority" },
		{ shortName: "C", value: "PH" },
	]
	ca.setSubject(caName)
	ca.setIssuer(caName)
	ca.setExtensions([{ name: "basicConstraints", cA: true, critical: true }])
	ca.sign(caKeys.privateKey, forge.md.sha256.create())

	const leafKeys = forge.pki.rsa.generateKeyPair(2048)
	const leaf = forge.pki.createCertificate()
	leaf.publicKey = leafKeys.publicKey
	leaf.serialNumber = "0a1b2c"
	leaf.validity.notBefore = options.notBefore ?? new Date(now.getTime() - 3600_000)
	leaf.validity.notAfter = options.notAfter ?? new Date(now.getTime() + 10 * 86_400_000)
	leaf.setSubject([
		{ shortName: "CN", value: options.commonName ?? "Juan Dela Cruz" },
		{ shortName: "O", value: "Fixture Agency" },
		{ shortName: "C", value: "PH" },
	])
	leaf.setIssuer(caName)
	leaf.setExtensions([
		{ name: "basicConstraints", cA: false },
		{
			name: "keyUsage",
			critical: true,
			digitalSignature: options.keyUsage?.digitalSignature ?? true,
			nonRepudiation: options.keyUsage?.nonRepudiation ?? false,
			keyEncipherment: false,
		},
		// Pushed in as raw DER, by id, because forge writes neither.
		...(options.revocation?.ocsp || options.revocation?.caIssuers
			? [
					{
						id: "1.3.6.1.5.5.7.1.1",
						critical: false,
						value: authorityInfoAccessDer({
							ocsp: options.revocation.ocsp ?? [],
							caIssuers: options.revocation.caIssuers ?? [],
						}),
					},
				]
			: []),
		...(options.revocation?.crl
			? [
					{
						id: "2.5.29.31",
						critical: false,
						value: crlDistributionPointsDer(options.revocation.crl),
					},
				]
			: []),
	])
	leaf.sign(caKeys.privateKey, forge.md.sha256.create())

	const asn1 = forge.pkcs12.toPkcs12Asn1(
		leafKeys.privateKey,
		options.includeChain ? [leaf, ca] : [leaf],
		PASSWORD,
		{ algorithm: "3des" }
	)
	const der = forge.asn1.toDer(asn1).getBytes()

	return {
		p12: new Uint8Array(Buffer.from(der, "binary")),
		caPem: forge.pki.certificateToPem(ca),
	}
}

describe("parseP12", () => {
	let fixture: Fixture

	beforeAll(() => {
		fixture = buildFixture({})
	})

	it("reads the certificate's identity facts out of a valid keystore", () => {
		const keystore = parseP12(fixture.p12, PASSWORD)

		expect(keystore.summary.subjectCommonName).toBe("Juan Dela Cruz")
		expect(keystore.summary.subjectDistinguishedName).toContain("CN=Juan Dela Cruz")
		expect(keystore.summary.issuerCommonName).toBe("Fixture Signing CA")
		expect(keystore.summary.serialNumber).toBe("0A1B2C")
		expect(keystore.summary.keyAlgorithm).toBe("RSA-2048")
		expect(keystore.summary.fingerprintSha256).toMatch(/^[0-9A-F]{64}$/)
		expect(keystore.summary.allowsDigitalSignature).toBe(true)
		expect(keystore.certificatePem).toContain("BEGIN CERTIFICATE")
		expect(keystore.privateKeyPem).toContain("PRIVATE KEY")
	})

	it("reports a wrong password distinctly from a corrupt file", () => {
		// The distinction matters: a PNPKI p12 can only be downloaded once, so
		// telling a signer who mistyped that their file is corrupt sends them to
		// re-download something they cannot re-download.
		try {
			parseP12(fixture.p12, "not-the-password")
			expect.unreachable("a wrong password must be rejected")
		} catch (error) {
			expect(error).toBeInstanceOf(CertificateError)
			expect((error as CertificateError).code).toBe("WRONG_PASSWORD")
		}
	})

	it("rejects bytes that are not a keystore at all", () => {
		const notAP12 = new Uint8Array(Buffer.from("%PDF-1.7 this is a pdf", "utf8"))
		try {
			parseP12(notAP12, PASSWORD)
			expect.unreachable("a non-p12 must be rejected")
		} catch (error) {
			expect((error as CertificateError).code).toBe("MALFORMED")
		}
	})

	it("rejects an oversized upload before parsing it", () => {
		const tooBig = new Uint8Array(MAX_KEYSTORE_BYTES + 1)
		try {
			parseP12(tooBig, PASSWORD)
			expect.unreachable("an oversized keystore must be rejected")
		} catch (error) {
			expect((error as CertificateError).code).toBe("TOO_LARGE")
		}
	})

	it("rejects an empty file", () => {
		try {
			parseP12(new Uint8Array(0), PASSWORD)
			expect.unreachable("an empty keystore must be rejected")
		} catch (error) {
			expect((error as CertificateError).code).toBe("MALFORMED")
		}
	})

	it("picks the leaf, not an intermediate, when the keystore ships a chain", () => {
		// Picking the first bag would sometimes pick the CA certificate and sign
		// as the authority rather than as the person.
		const withChain = buildFixture({ includeChain: true, commonName: "Maria Santos" })
		const keystore = parseP12(withChain.p12, PASSWORD)

		expect(keystore.summary.subjectCommonName).toBe("Maria Santos")
		expect(keystore.chainPem.length).toBeGreaterThan(0)
	})
})

describe("the revocation endpoints a certificate advertises", () => {
	// These are SC1's output and SC4's input. They were previously scanned out
	// of the raw DER with a regex, which was correct only for the LAST URI in an
	// extension — every earlier one came back with the following DER tag glued
	// to its path — and could not tell an OCSP responder from the caIssuers
	// pointer beside it. Nothing asserted the values, so neither showed up.
	it("reads an OCSP responder URL with nothing attached to it", () => {
		const fixture = buildFixture({
			revocation: { ocsp: ["http://ocsp.example.gov.ph/responder"] },
		})
		const { summary } = parseP12(fixture.p12, PASSWORD)

		// Asserted with `toEqual`, not `toContain`: the bug produced a URL that
		// started correctly and ended in `\u0000\u0001`.
		expect(summary.ocspUrls).toEqual(["http://ocsp.example.gov.ph/responder"])
	})

	it("reads a CRL distribution point without swallowing the next DER tag", () => {
		const fixture = buildFixture({ revocation: { crl: ["http://crl.example.gov.ph/ca.crl"] } })
		const { summary } = parseP12(fixture.p12, PASSWORD)

		// The old scan returned `…/ca.crl0\u0001` here, taking the following
		// tag byte as part of the path.
		expect(summary.crlUrls).toEqual(["http://crl.example.gov.ph/ca.crl"])
	})

	it("takes the URI exactly as encoded, whatever characters it contains", () => {
		// The URI comes from its own ASN.1 element, so no character class decides
		// where it ends. A scan has to guess, and every guess is wrong for some
		// legal URI.
		const fixture = buildFixture({ revocation: { crl: ["http://crl.example.gov.ph/a!b/ca.crl"] } })
		const { summary } = parseP12(fixture.p12, PASSWORD)

		expect(summary.crlUrls).toEqual(["http://crl.example.gov.ph/a!b/ca.crl"])
	})

	it("keeps the earlier distribution point clean, not just the last one", () => {
		// The exact shape that was broken: with two points, the first came back
		// as `…/a.crl0&` — the next SEQUENCE's tag and length byte, both
		// printable, appended to the path.
		const fixture = buildFixture({
			revocation: {
				crl: ["http://crl1.example.gov.ph/a.crl", "http://crl2.example.gov.ph/b.crl"],
			},
		})
		const { summary } = parseP12(fixture.p12, PASSWORD)

		expect(summary.crlUrls).toEqual([
			"http://crl1.example.gov.ph/a.crl",
			"http://crl2.example.gov.ph/b.crl",
		])
	})

	it("reports only OCSP responders, not the caIssuers pointer beside them", () => {
		// AIA usually carries both. A caIssuers URL names where to fetch the
		// issuer's certificate; POSTing an OCSP request at it is a guaranteed
		// failure, and SC4 would have done exactly that.
		const fixture = buildFixture({
			revocation: {
				ocsp: ["http://ocsp.example.gov.ph/responder"],
				caIssuers: ["http://aia.example.gov.ph/ca.p7c"],
			},
		})
		const { summary } = parseP12(fixture.p12, PASSWORD)

		expect(summary.ocspUrls).toEqual(["http://ocsp.example.gov.ph/responder"])
		expect(summary.crlUrls).toEqual([])
	})

	it("reports several of each, de-duplicated, in the order advertised", () => {
		const fixture = buildFixture({
			revocation: {
				ocsp: [
					"http://ocsp1.example.gov.ph/",
					"http://ocsp2.example.gov.ph/",
					"http://ocsp1.example.gov.ph/",
				],
				crl: ["http://crl1.example.gov.ph/a.crl", "http://crl2.example.gov.ph/b.crl"],
			},
		})
		const { summary } = parseP12(fixture.p12, PASSWORD)

		expect(summary.ocspUrls).toEqual([
			"http://ocsp1.example.gov.ph/",
			"http://ocsp2.example.gov.ph/",
		])
		expect(summary.crlUrls).toEqual([
			"http://crl1.example.gov.ph/a.crl",
			"http://crl2.example.gov.ph/b.crl",
		])
	})

	it("reports no endpoints for a certificate that advertises none", () => {
		// The common case for a fixture or a minimal CA, and not an error: SC4
		// decides what an absence means.
		const { summary } = parseP12(buildFixture({}).p12, PASSWORD)

		expect(summary.ocspUrls).toEqual([])
		expect(summary.crlUrls).toEqual([])
	})
})

describe("assertUsableForSigning", () => {
	it("accepts a current certificate that chains to a configured anchor", () => {
		const fixture = buildFixture({})
		const keystore = parseP12(fixture.p12, PASSWORD)
		const anchors = TrustAnchorStore.fromPem([fixture.caPem])

		expect(assertUsableForSigning(keystore, { anchors })).toEqual({ chainTrusted: true })
	})

	it("refuses an expired certificate, naming expiry rather than trust", () => {
		const past = new Date(Date.now() - 86_400_000)
		const fixture = buildFixture({
			notBefore: new Date(Date.now() - 2 * 86_400_000),
			notAfter: past,
		})
		const keystore = parseP12(fixture.p12, PASSWORD)
		const anchors = TrustAnchorStore.fromPem([fixture.caPem])

		try {
			assertUsableForSigning(keystore, { anchors })
			expect.unreachable("an expired certificate must be refused")
		} catch (error) {
			expect((error as CertificateError).code).toBe("EXPIRED")
		}
	})

	it("refuses a certificate that is not yet valid", () => {
		const fixture = buildFixture({
			notBefore: new Date(Date.now() + 86_400_000),
			notAfter: new Date(Date.now() + 10 * 86_400_000),
		})
		const keystore = parseP12(fixture.p12, PASSWORD)
		const anchors = TrustAnchorStore.fromPem([fixture.caPem])

		try {
			assertUsableForSigning(keystore, { anchors })
			expect.unreachable("a not-yet-valid certificate must be refused")
		} catch (error) {
			expect((error as CertificateError).code).toBe("NOT_YET_VALID")
		}
	})

	it("refuses a certificate whose chain does not reach a configured anchor", () => {
		const fixture = buildFixture({})
		// Anchors from a DIFFERENT CA: structurally fine, simply not trusted.
		const otherCa = buildFixture({})
		const anchors = TrustAnchorStore.fromPem([otherCa.caPem])
		const keystore = parseP12(fixture.p12, PASSWORD)

		try {
			assertUsableForSigning(keystore, { anchors })
			expect.unreachable("an untrusted chain must be refused")
		} catch (error) {
			expect((error as CertificateError).code).toBe("UNTRUSTED_CHAIN")
		}
	})

	it("refuses a certificate whose key usage forbids signing", () => {
		const fixture = buildFixture({
			keyUsage: { digitalSignature: false, nonRepudiation: false },
		})
		const keystore = parseP12(fixture.p12, PASSWORD)
		const anchors = TrustAnchorStore.fromPem([fixture.caPem])

		try {
			assertUsableForSigning(keystore, { anchors })
			expect.unreachable("a non-signing certificate must be refused")
		} catch (error) {
			expect((error as CertificateError).code).toBe("WRONG_KEY_USAGE")
		}
	})

	it("checks expiry before trust, so the reason given is the useful one", () => {
		// Both wrong at once: expired AND untrusted. The signer needs to hear
		// "expired" — the trust failure is true but tells them nothing to act on.
		const fixture = buildFixture({
			notBefore: new Date(Date.now() - 2 * 86_400_000),
			notAfter: new Date(Date.now() - 86_400_000),
		})
		const keystore = parseP12(fixture.p12, PASSWORD)

		try {
			assertUsableForSigning(keystore, { anchors: TrustAnchorStore.empty() })
			expect.unreachable("must refuse")
		} catch (error) {
			expect((error as CertificateError).code).toBe("EXPIRED")
		}
	})

	it("reports an unconfigured trust store rather than claiming verification", () => {
		const fixture = buildFixture({})
		const keystore = parseP12(fixture.p12, PASSWORD)
		const anchors = TrustAnchorStore.empty()

		expect(anchors.isConfigured).toBe(false)
		// Trust not required: the chain is reported untrusted, not refused.
		expect(assertUsableForSigning(keystore, { anchors, requireTrustedChain: false })).toEqual({
			chainTrusted: false,
		})
	})
})

describe("withKeystore", () => {
	it("releases key material once the callback completes", async () => {
		const fixture = buildFixture({})
		let captured: { privateKeyPem: string } | undefined

		const subject = await withKeystore(fixture.p12, PASSWORD, keystore => {
			expect(keystore.privateKeyPem).toContain("PRIVATE KEY")
			captured = keystore
			return keystore.summary.subjectCommonName
		})

		expect(subject).toBe("Juan Dela Cruz")
		// The caller's reference no longer holds the key.
		expect(captured?.privateKeyPem).toBe("")
	})

	it("releases key material even when the callback throws", async () => {
		const fixture = buildFixture({})
		let captured: { privateKeyPem: string } | undefined

		await expect(
			withKeystore(fixture.p12, PASSWORD, keystore => {
				captured = keystore
				throw new Error("signing blew up")
			})
		).rejects.toThrow("signing blew up")

		// The whole point of the `finally`: a throw mid-signature must not leave
		// the private key reachable.
		expect(captured?.privateKeyPem).toBe("")
	})
})
