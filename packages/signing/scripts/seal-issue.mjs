#!/usr/bin/env node
/**
 * Issue the platform (organization) seal from the Quanby Signing CA and print
 * the three environment values the backend needs.
 *
 *   --valid-until  ISO date the leaf expires (required)
 *   --ca-dir       certificate directory (default: the anchors slot)
 *   --kek          reuse an existing base64 KEK instead of generating one
 *
 * SIGNING_CA_KEY_DIR and SIGNING_CA_KEY_PASSPHRASE come from the environment.
 *
 * The subject is the accredited facility in `CN` and the operator in `O` — see
 * SEAL_COMMON_NAME. A certificate subject is permanent on every document
 * signed with it, so the subject is printed for review before anything is
 * wired.
 *
 * Output goes to stdout only and is never written to disk. The wrapped key and
 * the KEK are secrets: capture them straight into your secrets store, and note
 * that losing the KEK strands every document the seal has signed.
 */
import { existsSync, writeFileSync } from "node:fs"
import { randomBytes } from "node:crypto"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const dist = join(here, "../dist/quanby-ca.js")

if (
	process.argv.includes("--passphrase") ||
	process.argv.some(arg => arg.startsWith("--passphrase="))
) {
	console.error("Passphrases are read from the environment, not from arguments.")
	process.exit(1)
}

if (!existsSync(dist)) {
	console.error("Build @repo/signing first (pnpm -F @repo/signing build), then re-run seal:issue.")
	process.exit(1)
}

const { anchorBundleDirectory } = await import("../dist/anchor-bundle.js")
const { issueSealCertificate } = await import("../dist/quanby-ca.js")
const { wrapPkcs8, sealKekFromBase64 } = await import("../dist/encrypted-signing-key.js")

const validUntilText = flag("--valid-until")
const caDir = flag("--ca-dir") ?? anchorBundleDirectory("quanby-signing-ca")
const keyDir = process.env.SIGNING_CA_KEY_DIR
const keyPassphrase = process.env.SIGNING_CA_KEY_PASSPHRASE
const kekFlag = flag("--kek")

if (!validUntilText || !keyDir || !keyPassphrase) {
	console.error(
		"seal:issue requires --valid-until, SIGNING_CA_KEY_DIR and SIGNING_CA_KEY_PASSPHRASE"
	)
	process.exit(1)
}

const validUntil = new Date(validUntilText)
if (Number.isNaN(validUntil.getTime())) {
	console.error(`--valid-until is not a date: ${validUntilText}`)
	process.exit(1)
}

// A KEK is 32 bytes. Reusing the existing one keeps a reissued seal readable by
// a deployment that is already configured; a fresh one must be deployed with
// the wrapped key or the seal cannot be opened.
const kekBase64 = kekFlag ?? randomBytes(32).toString("base64")
let kek
try {
	kek = sealKekFromBase64(kekBase64)
} catch (error) {
	console.error(`--kek is not a base64 32-byte key: ${error?.message ?? error}`)
	process.exit(1)
}

const result = issueSealCertificate({ caDir, keyDir, keyPassphrase, validUntil })

// Wrapped immediately; the plaintext PKCS#8 is never printed and never stored.
const wrapped = wrapPkcs8(result.privateKeyPem, kek)

console.log(`Issued platform seal`)
console.log(`  subject      ${result.subject}`)
console.log(`  serial       ${result.serialNumber}`)
console.log(`  valid until  ${validUntil.toISOString()}`)
console.log(`  chain        ${result.chainPem.length} certificate(s) (issuing CA, then root)`)
console.log(
	`\nReview the subject above before wiring this. It is permanent on every document the seal signs.\n`
)

const envPath = flag("--out")
// Quoted, multi-line, real newlines — the shape SIGNING_CA_*_CERT_PEM already
// uses in the deploy env. `optionalEnvText` does not unescape, so a literal
// backslash-n here would reach node-forge as text and fail to parse.
const lines = [
	`SIGNING_SEAL_KEK=${kekBase64}`,
	`SIGNING_SEAL_CERTIFICATE_PEM="${result.certificatePem.trim()}"`,
	`SIGNING_SEAL_CHAIN_PEM="${result.chainPem.map(pem => pem.trim()).join("\n")}"`,
	`SIGNING_SEAL_ENCRYPTED_PRIVATE_KEY=${wrapped}`,
]

if (envPath) {
	// Opt-in only, and announced: these four lines are the seal's private key.
	writeFileSync(envPath, `${lines.join("\n")}\n`, { mode: 0o600 })
	console.log(`Wrote ${lines.length} values to ${envPath} (mode 600). It holds the seal key.`)
} else {
	console.log(lines.join("\n"))
	console.log(
		`\nSIGNING_SEAL_KEK and SIGNING_SEAL_ENCRYPTED_PRIVATE_KEY are secrets. Store them together:` +
			` the key is unreadable without the KEK, and losing the KEK strands every sealed document.` +
			`\nPass --out <path> to write them to a 600 file instead of this terminal.`
	)
}

function flag(name) {
	const index = process.argv.indexOf(name)
	if (index !== -1 && process.argv[index + 1]) return process.argv[index + 1]
	const inline = process.argv.find(arg => arg.startsWith(`${name}=`))
	return inline ? inline.slice(name.length + 1) : undefined
}
