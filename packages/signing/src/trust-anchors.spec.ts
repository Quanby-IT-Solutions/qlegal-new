/**
 * The trust-anchor store itself.
 *
 * `parse-p12.spec.ts` exercises `assertUsableForSigning`, which is the store's
 * main consumer and covers chain verification through it. What is left — and
 * what this file pins — is the store's own configuration behaviour: how PEM
 * text becomes anchors, what happens when that text is wrong, and the issuer
 * lookup SC4 depends on. Those are deployment-time properties, and the cost of
 * getting them wrong is paid at boot or at the first signature.
 *
 * Fixtures are generated here with node-forge: a real CA, a real intermediate,
 * a real leaf. No certificate is checked in.
 */

import forge from "node-forge"
import { beforeAll, describe, expect, it } from "vitest"

import { TrustAnchorStore } from "./trust-anchors.js"

type Authority = {
	certificate: forge.pki.Certificate
	keys: forge.pki.rsa.KeyPair
	pem: string
}

function makeAuthority(commonName: string, issuer?: Authority): Authority {
	const keys = forge.pki.rsa.generateKeyPair(2048)
	const certificate = forge.pki.createCertificate()
	certificate.publicKey = keys.publicKey
	certificate.serialNumber = "01"
	certificate.validity.notBefore = new Date(Date.now() - 86_400_000)
	certificate.validity.notAfter = new Date(Date.now() + 10 * 86_400_000)
	const subject = [
		{ shortName: "CN", value: commonName },
		{ shortName: "C", value: "PH" },
	]
	certificate.setSubject(subject)
	certificate.setIssuer(issuer ? issuer.certificate.subject.attributes : subject)
	certificate.setExtensions([{ name: "basicConstraints", cA: true, critical: true }])
	certificate.sign((issuer ?? { keys }).keys.privateKey, forge.md.sha256.create())

	return { certificate, keys, pem: forge.pki.certificateToPem(certificate) }
}

function makeLeaf(issuer: Authority, commonName = "Juan Dela Cruz"): string {
	const keys = forge.pki.rsa.generateKeyPair(2048)
	const leaf = forge.pki.createCertificate()
	leaf.publicKey = keys.publicKey
	leaf.serialNumber = "0a1b"
	leaf.validity.notBefore = new Date(Date.now() - 3600_000)
	leaf.validity.notAfter = new Date(Date.now() + 10 * 86_400_000)
	leaf.setSubject([
		{ shortName: "CN", value: commonName },
		{ shortName: "C", value: "PH" },
	])
	leaf.setIssuer(issuer.certificate.subject.attributes)
	leaf.setExtensions([
		{ name: "basicConstraints", cA: false },
		{ name: "keyUsage", critical: true, digitalSignature: true },
	])
	leaf.sign(issuer.keys.privateKey, forge.md.sha256.create())
	return forge.pki.certificateToPem(leaf)
}

describe("TrustAnchorStore.fromPem", () => {
	let root: Authority
	let other: Authority

	beforeAll(() => {
		root = makeAuthority("Fixture PNPKI Root")
		other = makeAuthority("Unrelated Root")
	})

	it("loads several anchors from one concatenated bundle", () => {
		// How a CA chain is actually distributed: one file, several blocks. A
		// store that only read the first would trust the root and refuse every
		// certificate issued under the second.
		const store = TrustAnchorStore.fromPem([`${root.pem}\n${other.pem}`])

		expect(store.anchorCount).toBe(2)
		expect(store.isConfigured).toBe(true)
	})

	it("loads anchors given as separate strings", () => {
		const store = TrustAnchorStore.fromPem([root.pem, other.pem])

		expect(store.anchorCount).toBe(2)
	})

	it("ignores an empty or whitespace-only source", () => {
		// An unset environment variable arrives as "" through config. It means
		// "nothing configured", not "configuration is broken".
		const store = TrustAnchorStore.fromPem([root.pem, "", "   \n"])

		expect(store.anchorCount).toBe(1)
	})

	it("throws on text that is not a PEM certificate", () => {
		// Deliberately at construction, so a deployment with a mangled anchor
		// fails at boot rather than at the first signer's first attempt. The
		// provider builds this eagerly for exactly that reason.
		expect(() => TrustAnchorStore.fromPem(["not a certificate"])).toThrow()
	})

	it("throws on a PEM block that is not parseable as a certificate", () => {
		expect(() =>
			TrustAnchorStore.fromPem([
				"-----BEGIN CERTIFICATE-----\nbm90IGEgY2VydGlmaWNhdGU=\n-----END CERTIFICATE-----",
			])
		).toThrow()
	})

	it("reports an explicitly empty store as unconfigured", () => {
		const store = TrustAnchorStore.empty()

		expect(store.isConfigured).toBe(false)
		expect(store.anchorCount).toBe(0)
	})
})

describe("TrustAnchorStore.verifyChain", () => {
	let root: Authority
	let intermediate: Authority

	beforeAll(() => {
		root = makeAuthority("Fixture PNPKI Root")
		intermediate = makeAuthority("Fixture Government Signing CA G2", root)
	})

	it("accepts a leaf issued directly by an anchor", () => {
		const store = TrustAnchorStore.fromPem([root.pem])

		expect(store.verifyChain(makeLeaf(root))).toBe(true)
	})

	it("accepts a leaf that reaches the anchor through an intermediate it shipped with", () => {
		// The real PNPKI shape: the anchor is the root, and the keystore carries
		// the issuing CA. Without passing the intermediate there is no path.
		const store = TrustAnchorStore.fromPem([root.pem])
		const leaf = makeLeaf(intermediate)

		expect(store.verifyChain(leaf, [intermediate.pem])).toBe(true)
		expect(store.verifyChain(leaf)).toBe(false)
	})

	it("refuses a leaf from an authority that is not an anchor", () => {
		const store = TrustAnchorStore.fromPem([root.pem])

		expect(store.verifyChain(makeLeaf(makeAuthority("Somebody Else")))).toBe(false)
	})

	it("refuses everything when no anchors are configured", () => {
		// `verifyChain` answers the narrow question "does this reach something we
		// trust?" — and an empty store trusts nothing. Whether that should BLOCK
		// a signer is the caller's decision (`requireTrustedChain`), not this
		// method's.
		expect(TrustAnchorStore.empty().verifyChain(makeLeaf(root))).toBe(false)
	})

	it("answers false, not throws, for input that is not a certificate", () => {
		// "Untrusted" is an ordinary answer the caller turns into a refusal
		// reason. forge raises for several unrelated structural problems, and a
		// throw here would surface as a 500 instead of a 422.
		const store = TrustAnchorStore.fromPem([root.pem])

		expect(store.verifyChain("not a pem")).toBe(false)
		expect(store.verifyChain(makeLeaf(root), ["not a pem"])).toBe(false)
	})
})

describe("TrustAnchorStore.findIssuerPem", () => {
	let root: Authority

	beforeAll(() => {
		root = makeAuthority("Fixture PNPKI Root")
	})

	it("returns the anchor that issued the leaf", () => {
		// OCSP identifies a certificate by its ISSUER's name and key hashes, and
		// a signer's keystore often ships without the issuer. The configured
		// anchors are the one place it is reliably available, which is why SC4
		// asks the store rather than the keystore.
		const store = TrustAnchorStore.fromPem([root.pem])

		expect(store.findIssuerPem(makeLeaf(root))).toBe(root.pem)
	})

	it("returns null when no anchor issued the leaf", () => {
		const store = TrustAnchorStore.fromPem([root.pem])

		expect(store.findIssuerPem(makeLeaf(makeAuthority("Somebody Else")))).toBeNull()
	})

	it("returns null rather than throwing for input that is not a certificate", () => {
		expect(TrustAnchorStore.fromPem([root.pem]).findIssuerPem("not a pem")).toBeNull()
	})

	it("returns null from an unconfigured store", () => {
		expect(TrustAnchorStore.empty().findIssuerPem(makeLeaf(root))).toBeNull()
	})
})
