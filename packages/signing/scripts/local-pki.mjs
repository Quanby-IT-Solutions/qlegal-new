#!/usr/bin/env node
/**
 * Local-only test PKI: a CA the backend trusts, and a signer keystore it issued.
 *
 * Why: with no SIGNING_TRUST_ANCHORS_PEM the certificate check can only say
 * "Issuer trust not verified", and a self-signed .p12 would never chain to a
 * real PNPKI root anyway. This mints a CA, a signer certificate under it, and
 * points the backend at the CA, so "Check certificate" reports a trusted
 * issuer exactly as it would for a real PNPKI certificate.
 *
 * Usage (from the repo root):
 *   pnpm --filter @repo/signing pki:local            create once, reuse after
 *   pnpm --filter @repo/signing pki:local --force    mint a new CA and signer
 *
 * Writes to packages/signing/.local-pki/ (gitignored) and sets
 * SIGNING_TRUST_ANCHORS_PEM in apps/backend/.env. Never for production: the
 * CA key sits on disk next to the keystore it signed.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import forge from "node-forge"

const PASSPHRASE = "test-password"
const SIGNER_NAME = "Qsign Local Signer"

const here = dirname(fileURLToPath(import.meta.url))
const outDir = resolve(here, "../.local-pki")
const envPath = resolve(here, "../../../apps/backend/.env")
const files = {
	caPem: join(outDir, "local-ca.pem"),
	caKey: join(outDir, "local-ca.key.pem"),
	signerP12: join(outDir, "local-signer.p12"),
}
const force = process.argv.includes("--force")

function serial() {
	// Same rule as certificateSerial() in quanby-ca.ts. Sixteen bytes, first
	// forced into 0x01-0x7F, no 00 prefix. A leading 00 is stripped again on
	// verify when the next byte is below 0x80.
	const bytes = forge.random.getBytesSync(16)
	const cleared = bytes.charCodeAt(0) & 0x7f
	const first = cleared === 0 ? 0x01 : cleared
	return forge.util.bytesToHex(String.fromCharCode(first) + bytes.substring(1))
}

function years(from, count) {
	const date = new Date(from)
	date.setFullYear(date.getFullYear() + count)
	return date
}

function mint() {
	const now = new Date()
	const notBefore = new Date(now.getTime() - 24 * 60 * 60 * 1000)

	const caKeys = forge.pki.rsa.generateKeyPair(2048)
	const ca = forge.pki.createCertificate()
	ca.publicKey = caKeys.publicKey
	ca.serialNumber = serial()
	ca.validity.notBefore = notBefore
	ca.validity.notAfter = years(now, 10)
	const caName = [
		{ name: "commonName", value: "Qsign Local Test CA" },
		{ name: "organizationName", value: "Qsign (local testing only)" },
		{ name: "countryName", value: "PH" },
	]
	ca.setSubject(caName)
	ca.setIssuer(caName)
	ca.setExtensions([
		{ name: "basicConstraints", cA: true, critical: true },
		{ name: "keyUsage", keyCertSign: true, cRLSign: true, critical: true },
		{ name: "subjectKeyIdentifier" },
	])
	ca.sign(caKeys.privateKey, forge.md.sha256.create())

	const leafKeys = forge.pki.rsa.generateKeyPair(2048)
	const leaf = forge.pki.createCertificate()
	leaf.publicKey = leafKeys.publicKey
	leaf.serialNumber = serial()
	leaf.validity.notBefore = notBefore
	leaf.validity.notAfter = years(now, 2)
	leaf.setSubject([
		{ name: "commonName", value: SIGNER_NAME },
		{ name: "organizationName", value: "Qsign (local testing only)" },
		{ name: "countryName", value: "PH" },
	])
	leaf.setIssuer(caName)
	leaf.setExtensions([
		{ name: "basicConstraints", cA: false },
		{ name: "keyUsage", digitalSignature: true, nonRepudiation: true, critical: true },
		{ name: "extKeyUsage", emailProtection: true },
		{ name: "subjectKeyIdentifier" },
		{ name: "authorityKeyIdentifier", keyIdentifier: ca.generateSubjectKeyIdentifier().getBytes() },
	])
	leaf.sign(caKeys.privateKey, forge.md.sha256.create())

	// The CA rides along in the keystore, as issuer certificates do in real
	// PNPKI keystores, so the signature's DSS can carry the full chain.
	const p12 = forge.pkcs12.toPkcs12Asn1(leafKeys.privateKey, [leaf, ca], PASSPHRASE, {
		algorithm: "3des",
		friendlyName: SIGNER_NAME,
	})

	mkdirSync(outDir, { recursive: true })
	writeFileSync(files.caPem, forge.pki.certificateToPem(ca))
	writeFileSync(files.caKey, forge.pki.privateKeyToPem(caKeys.privateKey))
	writeFileSync(files.signerP12, Buffer.from(forge.asn1.toDer(p12).getBytes(), "binary"))
}

/** Set (or replace) one variable in the backend .env, as a single \n-escaped line. */
function writeEnv(caPem) {
	if (!existsSync(envPath)) {
		console.warn(`! ${envPath} not found — set SIGNING_TRUST_ANCHORS_PEM yourself.`)
		return false
	}
	const value = caPem.trim().replace(/\r?\n/g, "\\n")
	const line = `SIGNING_TRUST_ANCHORS_PEM="${value}"`
	const current = readFileSync(envPath, "utf8")
	const pattern = /^SIGNING_TRUST_ANCHORS_PEM=.*$/m
	const next = pattern.test(current)
		? current.replace(pattern, () => line)
		: `${current.replace(/\s*$/, "")}\n\n# Local test CA from \`pnpm --filter @repo/signing pki:local\`.\n${line}\n`
	if (next !== current) writeFileSync(envPath, next)
	return next !== current
}

const existing = existsSync(files.caPem) && existsSync(files.signerP12)
if (existing && !force) {
	console.log("Local PKI already exists — reusing it (pass --force for a new one).")
} else {
	console.log("Minting a local CA and signer keystore…")
	mint()
}

const caPem = readFileSync(files.caPem, "utf8")
const envChanged = writeEnv(caPem)
const show = path => relative(process.cwd(), path) || path

console.log(`
Done.
  Signer keystore : ${show(files.signerP12)}
  Passphrase      : ${PASSPHRASE}
  Trusted CA      : ${show(files.caPem)}
  Backend .env    : ${envChanged ? "SIGNING_TRUST_ANCHORS_PEM updated" : "already up to date"}

Next: restart the backend and look for "Loaded 1 signing trust anchor(s)".
Then on a Sign page, upload the keystore above, enter the passphrase and press
"Check certificate" — it should read "Trusted issuer".`)
