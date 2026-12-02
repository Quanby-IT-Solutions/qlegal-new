import { createHash } from "node:crypto"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import forge from "node-forge"

import { anchorsDirectory, packageRoot } from "../package-root.cjs"
import { TrustAnchorStore } from "./trust-anchors.js"

/**
 * One committed CA certificate in a trust bundle.
 *
 * `sha256` is the uppercase hex SHA-256 of the certificate DER, the same
 * fingerprint `summarizeCertificate` reports. It is not a hash of the PEM
 * text, so a re-wrap of the same certificate still matches.
 */
export type AnchorCertificateEntry = {
	file: string
	role: "root" | "issuing"
	sha256: string
}

export type AnchorManifest = {
	name: string
	generatedAt: string | null
	certificates: AnchorCertificateEntry[]
}

const BUNDLE_NAME = /^[a-z0-9][a-z0-9-]*$/
const CERTIFICATE_FILE = /\.(pem|crt|cer)$/i

/** The `@repo/signing` package root. Independent of `process.cwd()`. */
export function signingPackageRoot(): string {
	return packageRoot
}

export function anchorBundleDirectory(name: string): string {
	assertBundleName(name)
	return join(anchorsDirectory, name)
}

/** SHA-256 of the certificate DER, uppercase hex. */
export function certificateDerSha256(pem: string): string {
	const certificate = forge.pki.certificateFromPem(pem)
	const der = forge.asn1.toDer(forge.pki.certificateToAsn1(certificate)).getBytes()
	return createHash("sha256").update(Buffer.from(der, "binary")).digest("hex").toUpperCase()
}

/**
 * Load one named bundle from `packages/signing/anchors/<name>/`.
 *
 * The path is the package root, not `process.cwd()`, so a backend booted from
 * `apps/backend` and a unit test see the same committed manifest.
 *
 * An empty `certificates` list is a successful empty bundle. A fingerprint
 * that does not match, a listed file that is missing, or a PEM/certificate
 * file that the manifest does not name fails the load. `manifest.json` itself
 * is not an unlisted certificate.
 */
export function loadBundle(name: string): { directory: string; pems: string[] } {
	assertBundleName(name)
	return loadBundleFromDirectory(anchorBundleDirectory(name), name)
}

/** The manifest check, given a directory. `loadBundle` is this plus the package-root path. */
export function loadBundleFromDirectory(
	directory: string,
	name: string
): { directory: string; pems: string[] } {
	const manifestPath = join(directory, "manifest.json")
	if (!existsSync(manifestPath)) {
		throw new Error(`Trust anchor bundle "${name}" has no manifest`)
	}

	const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as AnchorManifest
	if (manifest.name !== name) {
		throw new Error(`Trust anchor bundle "${name}" manifest name does not match the directory`)
	}
	if (!Array.isArray(manifest.certificates)) {
		throw new Error(`Trust anchor bundle "${name}" manifest has no certificate list`)
	}

	const listed = new Set(manifest.certificates.map(entry => entry.file))
	for (const entry of readdirSync(directory)) {
		if (entry === "manifest.json") continue
		if (listed.has(entry)) continue
		if (CERTIFICATE_FILE.test(entry)) {
			throw new Error(`Trust anchor bundle "${name}" contains unlisted certificate ${entry}`)
		}
	}

	const pems: string[] = []
	for (const entry of manifest.certificates) {
		const filePath = join(directory, entry.file)
		if (!existsSync(filePath)) {
			throw new Error(`Trust anchor bundle "${name}" is missing ${entry.file}`)
		}
		const pem = readFileSync(filePath, "utf8")
		const fingerprint = certificateDerSha256(pem)
		if (fingerprint !== entry.sha256.toUpperCase()) {
			throw new Error(`Trust anchor fingerprint mismatch for ${entry.file} in bundle "${name}"`)
		}
		pems.push(pem)
	}

	return { directory, pems }
}

/**
 * The store the backend boots with.
 *
 * The named bundle is loaded first. `extraPem` is merged after it (optional
 * slots such as PNPKI). The same DER is kept once. No certificates at all is
 * an empty store: trust is not configured, and a notarial act is refused.
 */
export function loadConfiguredAnchors(input: {
	bundleName?: string | null
	extraPem?: string | null
}): TrustAnchorStore {
	const pems: string[] = []
	const bundleName = input.bundleName?.trim()
	if (bundleName) {
		pems.push(...loadBundle(bundleName).pems)
	}
	const extra = input.extraPem?.trim()
	if (extra) pems.push(extra)

	const seen = new Set<string>()
	const unique: string[] = []
	for (const pem of pems) {
		const blocks = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) ?? []
		if (blocks.length === 0) {
			unique.push(pem)
			continue
		}
		const kept: string[] = []
		for (const block of blocks) {
			const fingerprint = certificateDerSha256(block)
			if (seen.has(fingerprint)) continue
			seen.add(fingerprint)
			kept.push(block)
		}
		if (kept.length > 0) unique.push(kept.join("\n"))
	}

	if (unique.length === 0) return TrustAnchorStore.empty()
	return TrustAnchorStore.fromPem(unique)
}

function assertBundleName(name: string): void {
	if (!BUNDLE_NAME.test(name)) {
		throw new Error(`Trust anchor bundle name is not valid: ${name}`)
	}
}
