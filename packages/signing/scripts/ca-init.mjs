#!/usr/bin/env node
/**
 * Create the Quanby Signing CA.
 *
 * Secrets come from the environment, never from argv:
 *   SIGNING_CA_KEY_DIR
 *   SIGNING_CA_KEY_PASSPHRASE
 *   SIGNING_CA_CRL_URL
 *
 * `--out` is the certificate directory. It defaults to the committed
 * anchors slot. This process does not print the passphrase or the keys.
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
	console.error("Build @repo/signing first (pnpm -F @repo/signing build), then re-run ca:init.")
	process.exit(1)
}

const { anchorBundleDirectory } = await import("../dist/anchor-bundle.js")
const { initQuanbyCa } = await import("../dist/quanby-ca.js")

const keyDir = process.env.SIGNING_CA_KEY_DIR
const passphrase = process.env.SIGNING_CA_KEY_PASSPHRASE
const crlUrl = process.env.SIGNING_CA_CRL_URL
if (!keyDir || !passphrase || !crlUrl) {
	console.error("ca:init requires SIGNING_CA_KEY_DIR, SIGNING_CA_KEY_PASSPHRASE, and SIGNING_CA_CRL_URL")
	process.exit(1)
}

const out = flag("--out") ?? anchorBundleDirectory("quanby-signing-ca")

try {
	const result = initQuanbyCa({ keyDir, outDir: out, passphrase, crlUrl })
	console.log(`Wrote Quanby Signing CA certificates to ${result.outDir}`)
} catch (error) {
	console.error(error instanceof Error ? error.message : "ca:init failed")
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
