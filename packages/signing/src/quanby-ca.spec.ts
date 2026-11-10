/**
 * The Quanby Signing CA ceremony, exercised in a temp directory.
 *
 * Same functions `ca:init` and `ca:issue-enp` call. No network, no committed
 * key, and the private keys stay outside this repository.
 */

import { mkdtempSync, readdirSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import forge from "node-forge"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { certificateDerSha256, signingPackageRoot } from "./anchor-bundle.js"
import { parseP12 } from "./parse-p12.js"
import {
	formatIssueLog,
	initQuanbyCa,
	issueEnpCertificate,
	QUANBY_CA_ORGANIZATION,
} from "./quanby-ca.js"
import { TrustAnchorStore } from "./trust-anchors.js"

const PASSPHRASE = "throwaway-ca-pass"
const P12_PASSPHRASE = "throwaway-enp-pass"
const CRL = "http://127.0.0.1/crl/quanby-test.crl"

const root = mkdtempSync(join(tmpdir(), "qsign-quanby-ca-"))
const keyDir = join(root, "keys")
const caDir = join(root, "ca")
const now = new Date("2026-06-01T00:00:00.000Z")
const validUntil = new Date("2027-06-01T00:00:00.000Z")

let issuedPath = ""

beforeAll(() => {
	initQuanbyCa({
		keyDir,
		outDir: caDir,
		passphrase: PASSPHRASE,
		crlUrl: CRL,
		now,
	})
	const issued = issueEnpCertificate({
		caDir,
		keyDir,
		keyPassphrase: PASSPHRASE,
		p12Passphrase: P12_PASSPHRASE,
		outPath: join(root, "enp.p12"),
		name: "Ada Notary",
		rollNumber: "29395",
		email: "ada@test.local",
		validUntil,
		now,
	})
	issuedPath = issued.outPath
})

afterAll(() => {
	// Temp files are outside the repo. Leaving them is harmless; nothing here
	// is a production key.
})

describe("initQuanbyCa", () => {
	it("writes encrypted PKCS#8 keys outside the certificate directory", () => {
		const rootKey = readFileSync(join(keyDir, "root.key.pem"), "utf8")
		const issuingKey = readFileSync(join(keyDir, "issuing.key.pem"), "utf8")
		expect(rootKey).toContain("BEGIN ENCRYPTED PRIVATE KEY")
		expect(issuingKey).toContain("BEGIN ENCRYPTED PRIVATE KEY")
		expect(rootKey).not.toContain("BEGIN RSA PRIVATE KEY")
		expect(forge.pki.decryptRsaPrivateKey(rootKey, PASSPHRASE)).toBeTruthy()

		const certNames = readdirSync(caDir)
		expect(certNames.sort()).toEqual(["issuing.pem", "manifest.json", "root.pem"])
		const certText = certNames.map(name => readFileSync(join(caDir, name), "utf8")).join("\n")
		expect(certText).not.toContain("PRIVATE KEY")
		for (const file of ["root.pem", "issuing.pem"]) {
			const certificate = forge.pki.certificateFromPem(readFileSync(join(caDir, file), "utf8"))
			const organization = certificate.subject.getField("O")?.value
			expect(organization).toBe(QUANBY_CA_ORGANIZATION)
		}
	})

	it("records DER fingerprints that the bundle loader accepts", () => {
		const loaded = loadBundleFrom(caDir)
		expect(loaded.pems).toHaveLength(2)
		const store = TrustAnchorStore.fromPem(loaded.pems)
		expect(store.isConfigured).toBe(true)
		expect(store.anchorCount).toBe(2)
	})
})

describe("issueEnpCertificate", () => {
	it("packages a leaf that chains to the throwaway CA and ends at valid-until", () => {
		const keystore = parseP12(readFileSync(issuedPath), P12_PASSPHRASE)
		expect(keystore.summary.subjectCommonName).toBe("Ada Notary")
		expect(keystore.summary.subjectDistinguishedName).toContain(QUANBY_CA_ORGANIZATION)
		expect(keystore.summary.subjectDistinguishedName).toContain("29395")
		expect(keystore.summary.keyAlgorithm).toContain("3072")
		expect(keystore.summary.allowsDigitalSignature).toBe(true)
		expect(keystore.summary.validTo.getTime()).toBe(validUntil.getTime())
		expect(keystore.summary.validTo.getTime()).toBeLessThanOrEqual(validUntil.getTime())

		const store = TrustAnchorStore.fromPem([
			readFileSync(join(caDir, "root.pem"), "utf8"),
			readFileSync(join(caDir, "issuing.pem"), "utf8"),
		])
		expect(store.verifyChain(keystore.certificatePem, keystore.chainPem)).toBe(true)

		const log = formatIssueLog({
			subject: keystore.summary.subjectDistinguishedName,
			serialNumber: keystore.summary.serialNumber,
		})
		expect(log).toContain(keystore.summary.serialNumber)
		expect(log).not.toContain(P12_PASSPHRASE)
		expect(log).not.toContain(PASSPHRASE)
	})

	it("refuses a valid-until that is not after the clock", () => {
		expect(() =>
			issueEnpCertificate({
				caDir,
				keyDir,
				keyPassphrase: PASSPHRASE,
				p12Passphrase: P12_PASSPHRASE,
				outPath: join(root, "late.p12"),
				name: "Ada Notary",
				rollNumber: "29395",
				email: "ada@test.local",
				validUntil: now,
				now,
			})
		).toThrow(/--valid-until/)
	})

	it("refuses a key directory inside the repository", () => {
		expect(() =>
			initQuanbyCa({
				keyDir: join(signingPackageRoot(), "anchors"),
				outDir: caDir,
				passphrase: PASSPHRASE,
				crlUrl: CRL,
				now,
			})
		).toThrow(/inside the repository/)
	})
})

function loadBundleFrom(directory: string) {
	const manifest = JSON.parse(readFileSync(join(directory, "manifest.json"), "utf8")) as {
		certificates: Array<{ file: string; sha256: string }>
	}
	const pems = manifest.certificates.map(entry => {
		const pem = readFileSync(join(directory, entry.file), "utf8")
		expect(certificateDerSha256(pem)).toBe(entry.sha256)
		return pem
	})
	return { pems }
}
