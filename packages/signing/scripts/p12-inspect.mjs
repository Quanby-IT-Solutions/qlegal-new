#!/usr/bin/env node
/**
 * Inspect a PKCS#12 keystore with the parser the platform actually uses.
 *
 *   --p12   path to the keystore
 *
 * SIGNING_P12_PASSPHRASE comes from the environment, never from an argument.
 *
 * Reports only public facts: how many certificates and keys the file holds,
 * their subjects and issuers, the key size, the validity window and the
 * revocation endpoints. The private key is parsed (that is the point — a file
 * whose key will not open is not a usable signing identity) and never printed.
 *
 * This runs `parseP12`, not a bespoke reader, so a file that passes here is a
 * file the seal and ENP paths can open. A PNPKI keystore can only be
 * downloaded once, so verifying it before wiring anything is worth the minute.
 */
import { existsSync } from "node:fs"
import { readFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const dist = join(here, "../dist/parse-p12.js")

if (
	process.argv.includes("--passphrase") ||
	process.argv.some(arg => arg.startsWith("--passphrase="))
) {
	console.error("Passphrases are read from SIGNING_P12_PASSPHRASE, not from arguments.")
	process.exit(1)
}

if (!existsSync(dist)) {
	console.error("Build @repo/signing first (pnpm -F @repo/signing build), then re-run p12:inspect.")
	process.exit(1)
}

const { parseP12, summarizeCertificate } = await import("../dist/parse-p12.js")
const forge = (await import("node-forge")).default

const p12Path = flag("--p12")
const passphrase = process.env.SIGNING_P12_PASSPHRASE

if (!p12Path || passphrase === undefined) {
	console.error("p12:inspect requires --p12 <path> and SIGNING_P12_PASSPHRASE")
	process.exit(1)
}

const bytes = new Uint8Array(await readFile(p12Path))

let keystore
try {
	keystore = parseP12(bytes, passphrase)
} catch (error) {
	// The distinction the platform makes, surfaced here too: a mistyped
	// passphrase must never be reported as a corrupt file.
	console.error(`REFUSED  ${error?.code ?? "UNKNOWN"}: ${error?.message ?? error}`)
	if (error?.code === "WRONG_PASSWORD") {
		console.error("\nThe file is intact — only the passphrase was wrong. Do not re-download.")
	}
	process.exit(1)
}

const s = keystore.summary
const line = (label, value) => console.log(`${label.padEnd(16)}${value}`)

console.log("OPENED — this keystore can sign.\n")
line("subject", s.subjectDistinguishedName)
line("issuer", s.issuerDistinguishedName)
line("serial", s.serialNumber)
line("key", s.keyAlgorithm)
line("valid from", s.validFrom.toISOString())
line("valid to", s.validTo.toISOString())
line("signing use", s.allowsDigitalSignature ? "permitted" : "NOT PERMITTED")
line("sha256", s.fingerprintSha256)
line("ocsp", s.ocspUrls.join(", ") || "(none advertised)")
line("crl", s.crlUrls.join(", ") || "(none advertised)")

const days = Math.floor((s.validTo.getTime() - Date.now()) / 86_400_000)
line("expires in", days >= 0 ? `${days} days` : `EXPIRED ${-days} days ago`)

console.log(`\nbundled chain   ${keystore.chainPem.length} certificate(s)`)
for (const pem of keystore.chainPem) {
	try {
		const chained = summarizeCertificate(forge.pki.certificateFromPem(pem))
		console.log(`  - ${chained.subjectDistinguishedName}`)
	} catch {
		console.log("  - (unreadable chain entry)")
	}
}
if (keystore.chainPem.length === 0) {
	console.log("  (none — the issuing CA must come from the trust anchors instead)")
}

function flag(name) {
	const index = process.argv.indexOf(name)
	if (index !== -1 && process.argv[index + 1]) return process.argv[index + 1]
	const inline = process.argv.find(arg => arg.startsWith(`${name}=`))
	return inline ? inline.slice(name.length + 1) : undefined
}
