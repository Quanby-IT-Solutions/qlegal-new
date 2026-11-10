#!/usr/bin/env node
/**
 * Issue one ENP certificate from the Quanby Signing CA.
 *
 *   --name, --roll, --email, --valid-until, --out
 *   --ca-dir   certificate directory (default: the anchors slot)
 *
 * SIGNING_CA_KEY_DIR, SIGNING_CA_KEY_PASSPHRASE and SIGNING_ENP_P12_PASSPHRASE
 * come from the environment. The log line is the subject and the serial.
 */
import { existsSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const dist = join(here, "../dist/quanby-ca.js")

if (process.argv.includes("--passphrase") || process.argv.some(arg => arg.startsWith("--passphrase="))) {
	console.error("Passphrases are read from the environment, not from arguments.")
	process.exit(1)
}

if (!existsSync(dist)) {
	console.error("Build @repo/signing first (pnpm -F @repo/signing build), then re-run ca:issue-enp.")
	process.exit(1)
}

const { anchorBundleDirectory } = await import("../dist/anchor-bundle.js")
const { formatIssueLog, issueEnpCertificate } = await import("../dist/quanby-ca.js")

const name = flag("--name")
const rollNumber = flag("--roll")
const email = flag("--email")
const validUntilText = flag("--valid-until")
const outPath = flag("--out")
const caDir = flag("--ca-dir") ?? anchorBundleDirectory("quanby-signing-ca")
const keyDir = process.env.SIGNING_CA_KEY_DIR
const keyPassphrase = process.env.SIGNING_CA_KEY_PASSPHRASE
const p12Passphrase = process.env.SIGNING_ENP_P12_PASSPHRASE

if (!name || !rollNumber || !email || !outPath || !keyDir || !keyPassphrase || !p12Passphrase) {
	console.error(
		"ca:issue-enp requires --name, --roll, --email, --out, SIGNING_CA_KEY_DIR, SIGNING_CA_KEY_PASSPHRASE, and SIGNING_ENP_P12_PASSPHRASE"
	)
	process.exit(1)
}
if (!validUntilText) {
	console.error("ca:issue-enp requires --valid-until, a date after the current time")
	process.exit(1)
}

const validUntil = new Date(validUntilText)
if (Number.isNaN(validUntil.getTime()) || validUntil.getTime() <= Date.now()) {
	console.error("ca:issue-enp requires --valid-until, a date after the current time")
	process.exit(1)
}

try {
	const result = issueEnpCertificate({
		caDir,
		keyDir,
		keyPassphrase,
		p12Passphrase,
		outPath,
		name,
		rollNumber,
		email,
		validUntil,
	})
	console.log(formatIssueLog(result))
} catch (error) {
	console.error(error instanceof Error ? error.message : "ca:issue-enp failed")
	process.exit(1)
}

function flag(name) {
	const index = process.argv.indexOf(name)
	if (index === -1) return undefined
	const value = process.argv[index + 1]
	if (!value || value.startsWith("--")) {
		console.error(`${name} requires a value`)
		process.exit(1)
	}
	return value
}
