import { generateKeyPairSync } from "node:crypto"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
	docusignPrivateKeyLoads,
	loadDocusignPrivateKeyPem,
	normalizeDocusignPrivateKeyPem,
} from "./docusign-private-key"

/** A real RSA-2048 PKCS#1 key, the shape DocuSign's JWT Grant expects. */
function makePem(): string {
	return generateKeyPairSync("rsa", {
		modulusLength: 2048,
		privateKeyEncoding: { type: "pkcs1", format: "pem" },
		publicKeyEncoding: { type: "spki", format: "pem" },
	}).privateKey
}

describe("docusign private key (CFG-1 / F-02)", () => {
	let dir: string
	let pem: string

	beforeAll(() => {
		pem = makePem()
		dir = mkdtempSync(join(tmpdir(), "qlegal-dsk-"))
	})

	afterAll(() => {
		rmSync(dir, { recursive: true, force: true })
	})

	describe("inline PEM accepts both .env shapes", () => {
		it("accepts a literal multi-line PEM", () => {
			expect(loadDocusignPrivateKeyPem({ privateKey: pem })).toContain("BEGIN RSA PRIVATE KEY")
		})

		it("accepts a single-line PEM with \\n escapes, as dotenv delivers it", () => {
			const escaped = pem.replace(/\n/g, "\\n")
			expect(escaped).not.toContain("\n")
			expect(loadDocusignPrivateKeyPem({ privateKey: escaped })).toBe(pem.trim())
		})

		it("normalizes escaped newlines without touching an already-literal PEM", () => {
			expect(normalizeDocusignPrivateKeyPem(pem)).toBe(pem.trim())
			expect(normalizeDocusignPrivateKeyPem(pem.replace(/\n/g, "\\n"))).toBe(pem.trim())
		})
	})

	describe("a key that is not parseable is rejected by name, not at first use", () => {
		it("rejects base64 with no PEM armor — the exact real-world paste failure", () => {
			// The body of a real key, but stripped of its BEGIN/END lines.
			const armorless = pem
				.split("\n")
				.filter(l => l && !l.startsWith("-----"))
				.join("\n")
			expect(() => loadDocusignPrivateKeyPem({ privateKey: armorless })).toThrow(
				/DOCUSIGN_PRIVATE_KEY is not a parseable private key/
			)
		})

		it("rejects a truncated PEM", () => {
			const truncated = `${pem.slice(0, 200)}\n-----END RSA PRIVATE KEY-----\n`
			expect(() => loadDocusignPrivateKeyPem({ privateKey: truncated })).toThrow(
				/not a parseable private key/
			)
		})

		it("rejects a set-but-empty value", () => {
			expect(() => loadDocusignPrivateKeyPem({ privateKey: "   " })).toThrow(
				/DOCUSIGN_PRIVATE_KEY_PATH or DOCUSIGN_PRIVATE_KEY is required/
			)
		})

		it("names the missing variable when neither source is set", () => {
			expect(() => loadDocusignPrivateKeyPem({})).toThrow(
				/DOCUSIGN_PRIVATE_KEY_PATH or DOCUSIGN_PRIVATE_KEY is required when DOCUMENT_SIGNING_PROVIDER=docusign/
			)
		})
	})

	describe("file path source", () => {
		it("loads a readable key file", () => {
			const path = join(dir, "good.key")
			writeFileSync(path, pem)
			expect(loadDocusignPrivateKeyPem({ privateKeyPath: path })).toBe(pem.trim())
		})

		it("takes precedence over an inline PEM, matching the historical loader", () => {
			const path = join(dir, "wins.key")
			writeFileSync(path, pem)
			const other = makePem()
			expect(loadDocusignPrivateKeyPem({ privateKeyPath: path, privateKey: other })).toBe(
				pem.trim()
			)
		})

		it("rejects an unreadable path and points at the inline alternative (F-02)", () => {
			// This is the committed configuration's failure: a Windows path on a POSIX host.
			expect(() =>
				loadDocusignPrivateKeyPem({
					privateKeyPath: "C:/docusign-quickstart/jwt_console_project/private.key",
				})
			).toThrow(/DOCUSIGN_PRIVATE_KEY_PATH is set but the file could not be read/)
		})

		it("rejects a file that exists but holds no usable key", () => {
			const path = join(dir, "junk.key")
			writeFileSync(path, "not a key at all")
			expect(() => loadDocusignPrivateKeyPem({ privateKeyPath: path })).toThrow(
				/DOCUSIGN_PRIVATE_KEY_PATH is not a parseable private key/
			)
		})
	})

	describe("no key material or path ever reaches an error message", () => {
		const secretPath = "/very/secret/location/private.key"

		it("omits the path from the unreadable-file message", () => {
			try {
				loadDocusignPrivateKeyPem({ privateKeyPath: secretPath })
				throw new Error("expected a throw")
			} catch (e) {
				const message = (e as Error).message
				expect(message).not.toContain(secretPath)
				expect(message).not.toContain("/very/secret")
			}
		})

		it("omits the key body from the unparseable-key message", () => {
			const armorless = pem
				.split("\n")
				.filter(l => l && !l.startsWith("-----"))
				.join("\n")
			try {
				loadDocusignPrivateKeyPem({ privateKey: armorless })
				throw new Error("expected a throw")
			} catch (e) {
				const message = (e as Error).message
				expect(message).not.toContain(armorless.slice(0, 40))
			}
		})
	})

	describe("docusignPrivateKeyLoads is the non-throwing guard form", () => {
		it("is true only when the key genuinely parses", () => {
			expect(docusignPrivateKeyLoads({ privateKey: pem })).toBe(true)
		})

		it("is false for a path that does not exist, where a non-empty check would say true", () => {
			expect(docusignPrivateKeyLoads({ privateKeyPath: "C:/nope/private.key" })).toBe(false)
		})

		it("is false when nothing is configured", () => {
			expect(docusignPrivateKeyLoads({})).toBe(false)
		})
	})
})
