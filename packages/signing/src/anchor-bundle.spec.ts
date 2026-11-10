/**
 * Bundle loading is a path next to this package, not the process cwd.
 */

import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import forge from "node-forge"
import { afterEach, describe, expect, it } from "vitest"

import {
	anchorBundleDirectory,
	certificateDerSha256,
	loadBundle,
	loadBundleFromDirectory,
	loadConfiguredAnchors,
} from "./anchor-bundle.js"

describe("loadBundle", () => {
	const cwd = process.cwd()

	afterEach(() => {
		process.chdir(cwd)
	})

	it("finds the committed empty quanby-signing-ca manifest without depending on cwd", () => {
		process.chdir(tmpdir())
		const loaded = loadBundle("quanby-signing-ca")
		expect(loaded.pems).toEqual([])
		expect(loaded.directory).toBe(anchorBundleDirectory("quanby-signing-ca"))
		expect(
			loaded.directory.endsWith(`${join("packages", "signing", "anchors", "quanby-signing-ca")}`)
		).toBe(true)
		const manifest = JSON.parse(readFileSync(join(loaded.directory, "manifest.json"), "utf8")) as {
			generatedAt: string | null
			certificates: unknown[]
		}
		expect(manifest.generatedAt).toBeNull()
		expect(manifest.certificates).toEqual([])
	})

	it("treats an empty bundle plus empty PEM as not configured", () => {
		const store = loadConfiguredAnchors({ bundleName: "quanby-signing-ca", extraPem: "  " })
		expect(store.isConfigured).toBe(false)
		expect(store.anchorCount).toBe(0)
	})

	it("fails when a listed fingerprint does not match", () => {
		const dir = mkdtempSync(join(tmpdir(), "qsign-anchor-mismatch-"))
		const { pem } = tinyCert("Loader CA")
		writeFileSync(join(dir, "root.pem"), pem)
		writeFileSync(
			join(dir, "manifest.json"),
			JSON.stringify({
				name: "loader-ca",
				generatedAt: "2026-06-01T00:00:00.000Z",
				certificates: [{ file: "root.pem", role: "root", sha256: "00".repeat(32) }],
			})
		)
		expect(certificateDerSha256(pem)).not.toBe("00".repeat(32).toUpperCase())
		expect(() => loadBundleFromDirectory(dir, "loader-ca")).toThrow(/fingerprint mismatch/)
	})

	it("merges an extra PEM into the empty in-house bundle", () => {
		const extra = tinyCert("Extra Slot").pem
		const merged = loadConfiguredAnchors({ bundleName: "quanby-signing-ca", extraPem: extra })
		expect(merged.isConfigured).toBe(true)
		expect(merged.anchorCount).toBe(1)
	})

	it("rejects an unlisted certificate file and ignores manifest.json", () => {
		const dir = mkdtempSync(join(tmpdir(), "qsign-anchor-unlisted-"))
		writeFileSync(
			join(dir, "manifest.json"),
			JSON.stringify({ name: "loader-ca", generatedAt: null, certificates: [] })
		)
		writeFileSync(join(dir, "notes.txt"), "not a certificate")
		expect(loadBundleFromDirectory(dir, "loader-ca").pems).toEqual([])
		writeFileSync(join(dir, "extra.pem"), tinyCert("Unlisted").pem)
		expect(() => loadBundleFromDirectory(dir, "loader-ca")).toThrow(
			/unlisted certificate extra.pem/
		)
	})
})

function tinyCert(commonName: string): { pem: string } {
	const keys = forge.pki.rsa.generateKeyPair(2048)
	const certificate = forge.pki.createCertificate()
	certificate.publicKey = keys.publicKey
	certificate.serialNumber = "01"
	certificate.validity.notBefore = new Date("2026-01-01T00:00:00.000Z")
	certificate.validity.notAfter = new Date("2036-01-01T00:00:00.000Z")
	const subject = [{ shortName: "CN", value: commonName }]
	certificate.setSubject(subject)
	certificate.setIssuer(subject)
	certificate.setExtensions([{ name: "basicConstraints", cA: true }])
	certificate.sign(keys.privateKey, forge.md.sha256.create())
	return { pem: forge.pki.certificateToPem(certificate) }
}
