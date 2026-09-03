import { createPrivateKey } from "node:crypto"
import { readFileSync } from "node:fs"

/**
 * DocuSign JWT Grant signing key (CFG-1 / F-02).
 *
 * Resolution and parsing live here rather than in the auth service so the same
 * check runs at two moments that must agree: env validation at boot, and the
 * first token mint. Before this existed, `docusignConfigured()` only tested that
 * a variable was non-empty — a path pointing at a file that does not exist on
 * this machine passed the guard, routed every signing call to DocuSign, and then
 * died on ENOENT mid-notarial-session.
 *
 * Nothing here ever logs, returns or embeds key material or the key's path: a
 * caller that surfaces these messages to an operator must be safe to do so.
 */

export type DocusignPrivateKeyInputs = {
	/** DOCUSIGN_PRIVATE_KEY_PATH — takes precedence, matching the historical loader. */
	privateKeyPath?: string | null
	/** DOCUSIGN_PRIVATE_KEY — PEM, either `\n`-escaped on one line or literal multi-line. */
	privateKey?: string | null
}

/**
 * A PEM pasted into a `.env` arrives one of two ways: quoted on a single line
 * with `\n` escapes, or as a literal multi-line block. Both are accepted.
 */
export function normalizeDocusignPrivateKeyPem(raw: string): string {
	return raw.replace(/\\n/g, "\n").trim()
}

function parseOrThrow(raw: string, variableName: string): string {
	const pem = normalizeDocusignPrivateKeyPem(raw)
	if (!pem) {
		throw new Error(`${variableName} is set but empty`)
	}
	try {
		createPrivateKey(pem)
	} catch {
		// Deliberately does not echo the value — this message reaches operator logs.
		throw new Error(
			`${variableName} is not a parseable private key. It must be a complete PEM block, ` +
				`including the -----BEGIN----- and -----END----- lines.`
		)
	}
	return pem
}

/**
 * Resolve the configured key and prove it parses.
 *
 * @throws Error naming the variable at fault — never the path or the key itself.
 */
export function loadDocusignPrivateKeyPem(inputs: DocusignPrivateKeyInputs): string {
	const path = inputs.privateKeyPath?.trim()
	if (path) {
		let contents: string
		try {
			contents = readFileSync(path, "utf8")
		} catch {
			throw new Error(
				`DOCUSIGN_PRIVATE_KEY_PATH is set but the file could not be read. ` +
					`Point it at a readable key file, or unset it and supply DOCUSIGN_PRIVATE_KEY instead.`
			)
		}
		return parseOrThrow(contents, "DOCUSIGN_PRIVATE_KEY_PATH")
	}

	const pem = inputs.privateKey?.trim()
	if (!pem) {
		throw new Error(
			"DOCUSIGN_PRIVATE_KEY_PATH or DOCUSIGN_PRIVATE_KEY is required when DOCUMENT_SIGNING_PROVIDER=docusign"
		)
	}
	return parseOrThrow(pem, "DOCUSIGN_PRIVATE_KEY")
}

/** Non-throwing form for guards. True only when the key actually loads and parses. */
export function docusignPrivateKeyLoads(inputs: DocusignPrivateKeyInputs): boolean {
	try {
		loadDocusignPrivateKeyPem(inputs)
		return true
	} catch {
		return false
	}
}
