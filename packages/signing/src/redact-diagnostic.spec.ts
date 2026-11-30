import { randomBytes } from "node:crypto"
import { describe, expect, it } from "vitest"

import { EncryptedKeyError } from "./encrypted-signing-key.js"
import { PdfSanitizeError } from "./pdf-sanitize.js"
import { diagnosticMessageAllowed, diagnosticText, redactDiagnostic } from "./redact-diagnostic.js"
import { TimestampError } from "./timestamp.js"
import { CertificateError } from "./types.js"

describe("redactDiagnostic", () => {
	it("swallows a quoted passphrase, including the exact QA case", () => {
		expect(redactDiagnostic('Passphrase="my secret phrase"')).toBe("Passphrase=[redacted]")
		expect(redactDiagnostic("password='two words here'")).toBe("password=[redacted]")
		expect(redactDiagnostic("token=abc")).toBe("token=[redacted]")
	})

	it("swallows a JSON-quoted key, including the exact QA cases", () => {
		expect(redactDiagnostic('{"password":"x y"}')).toBe('{"password=[redacted]}')
		expect(redactDiagnostic('{"passphrase": "a b c"}')).toBe('{"passphrase=[redacted]}')
		expect(redactDiagnostic('{"password":"x y"}')).not.toContain("x y")
		expect(redactDiagnostic('{"passphrase": "a b c"}')).not.toContain("a b c")
	})

	it("swallows a quoted value that contains an escaped quote", () => {
		const input = '{"password":"a\\"b c d"}'
		expect(redactDiagnostic(input)).toBe('{"password=[redacted]}')
		expect(redactDiagnostic(input)).not.toContain("b c d")
		expect(redactDiagnostic(input)).not.toContain("a\\")
	})

	it("redacts api keys, access tokens, refresh tokens, and client secrets", () => {
		const keys = [
			"apiKey",
			"api_key",
			"api-key",
			"x-api-key",
			"access_token",
			"accessToken",
			"refresh_token",
			"client_secret",
			"clientSecret",
			"_apiKey",
			"API-KEY",
		]
		for (const key of keys) {
			const redacted = redactDiagnostic(`${key}=super-secret-value`)
			expect(redacted).not.toContain("super-secret-value")
			expect(redacted).toContain("[redacted]")
		}
		expect(redactDiagnostic('{"x-api-key":"a b"}')).toBe('{"x-api-key=[redacted]}')
	})

	it("redacts a bare base64 run of 40 or more characters", () => {
		const kek = "A".repeat(44)
		expect(redactDiagnostic(`kek bytes ${kek}`)).toBe("kek bytes [redacted]")
		expect(redactDiagnostic(`short ${"A".repeat(39)}`)).toContain("A".repeat(39))
	})

	it("redacts unpadded base64 and base64url secrets, including those with slashes", () => {
		for (const bytes of [30, 33, 48]) {
			for (let i = 0; i < 80; i++) {
				const standard = randomBytes(bytes).toString("base64").replace(/=+$/, "")
				const url = randomBytes(bytes).toString("base64url")
				expect(redactDiagnostic(`kek ${standard}`)).not.toContain(standard)
				expect(redactDiagnostic(`kek ${url}`)).not.toContain(url)
			}
		}
	})

	it("redacts a Slack webhook token and a bare double slash", () => {
		const webhook = "https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXXXXXX"
		const redacted = redactDiagnostic(`post ${webhook}`)
		expect(redacted).not.toContain("XXXXXXXXXXXXXXXXXXXXXXXX")
		expect(redacted).not.toContain("T00000000/B00000000")
		const slashes = `//${"A".repeat(48)}`
		expect(redactDiagnostic(`see ${slashes}`)).not.toContain("A".repeat(40))
		expect(redactDiagnostic(`see /${"B".repeat(48)}`)).not.toContain("B".repeat(40))
	})

	it("redacts an unclosed quote, a spaced header, a prefixed key, and URL userinfo", () => {
		expect(redactDiagnostic('{"password":"a b c')).toBe('{"password=[redacted]')
		expect(redactDiagnostic("X-Api-Key: a b")).toBe("X-Api-Key=[redacted]")
		expect(redactDiagnostic("Authorization: Basic dXNlcjpwYXNz")).toBe("Authorization=[redacted]")
		expect(redactDiagnostic("Cookie: session=abc; theme=dark")).toBe("Cookie=[redacted]")
		expect(redactDiagnostic("Set-Cookie: id=1; HttpOnly")).toBe("Set-Cookie=[redacted]")
		expect(redactDiagnostic("DB_PASSWORD=hunter2")).toBe("DB_PASSWORD=[redacted]")
		expect(redactDiagnostic("dbPassword=hunter2")).toBe("dbPassword=[redacted]")
		expect(redactDiagnostic("SIGNING_CA_KEY_PASSPHRASE=hunter2")).toBe(
			"SIGNING_CA_KEY_PASSPHRASE=[redacted]"
		)
		expect(redactDiagnostic("postgres://user:pw@host/db")).toBe(
			"postgres://user:[REDACTED]@host/db"
		)
	})

	it("finishes a 100KB repeated key or email in linear time", () => {
		// Guards against catastrophic regex backtracking: a quadratic pattern on 100KB takes
		// seconds, a linear one about a millisecond. A 100ms wall-clock budget on one cold run
		// flaked under the parallel pre-push suite, so warm up, take the best of three runs and
		// allow 1s, which still fails any super-linear regression by orders of magnitude.
		const keys = "x-api-".repeat(Math.ceil(100_000 / "x-api-".length))
		const emails = "aaaa@bbbb.".repeat(Math.ceil(100_000 / "aaaa@bbbb.".length))
		const bestOf = (input: string): number => {
			redactDiagnostic(input)
			let best = Number.POSITIVE_INFINITY
			for (let run = 0; run < 3; run++) {
				const start = performance.now()
				redactDiagnostic(input)
				best = Math.min(best, performance.now() - start)
			}
			return best
		}
		expect(bestOf(keys)).toBeLessThan(1000)
		expect(bestOf(emails)).toBeLessThan(1000)
	})

	it("keeps a long file path and still redacts a real base64 secret", () => {
		const path =
			"/home/ubuntu/.cursor/projects/agent-repos-qlegal-new/packages/signing/src/redact-diagnostic.ts"
		expect(redactDiagnostic(`open ${path}`)).toBe(`open ${path}`)
		const relative = "packages/signing/src/redact-diagnostic-module-file-name"
		expect(redactDiagnostic(`open ${relative}`)).toBe(`open ${relative}`)
		const withSlash = `${"A".repeat(20)}+/${"B".repeat(22)}`
		expect(redactDiagnostic(`kek ${withSlash}`)).toBe("kek [redacted]")
	})

	it("redacts a base64url KEK and swallows its padding", () => {
		const urlKek = `${"A".repeat(20)}_${"-".repeat(22)}==`
		expect(redactDiagnostic(`kek ${urlKek}`)).toBe("kek [redacted]")
		expect(redactDiagnostic(`kek ${"A".repeat(43)}=`)).toBe("kek [redacted]")
		expect(redactDiagnostic(`kek ${"A".repeat(42)}==`)).not.toContain("=")
	})

	it("redacts unlabeled hex and keeps a labeled SHA-1 or SHA-256 digest", () => {
		const sha1 = "ab".repeat(20)
		const sha256 = "cd".repeat(32)
		expect(redactDiagnostic(sha1)).toBe("[redacted]")
		expect(redactDiagnostic(sha256)).toBe("[redacted]")
		expect(redactDiagnostic(`sha1 ${sha1}`)).toBe(`sha1 ${sha1}`)
		expect(redactDiagnostic(`SHA-1: ${sha1}`)).toBe(`SHA-1: ${sha1}`)
		expect(redactDiagnostic(`sha256=${sha256}`)).toBe(`sha256=${sha256}`)
		expect(redactDiagnostic(`SHA-256: ${sha256}`)).toBe(`SHA-256: ${sha256}`)
		expect(redactDiagnostic(`digest ${sha1}`)).toBe(`digest ${sha1}`)
		expect(redactDiagnostic(`digest: ${sha256}`)).toBe(`digest: ${sha256}`)
		// A SHA-1 label on a 64-character run is not a SHA-1 digest.
		expect(redactDiagnostic(`SHA-1: ${sha256}`)).toBe("SHA-1: [redacted]")
		expect(redactDiagnostic(`short ${"ab".repeat(19)}c`)).toContain(`${"ab".repeat(19)}c`)
	})

	it("redacts a bearer token and a JWT", () => {
		expect(redactDiagnostic("Authorization Bearer super-secret-token")).toBe(
			"Authorization Bearer [redacted]"
		)
		const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signaturevalue"
		expect(redactDiagnostic(`session ${jwt}`)).toBe("session [redacted jwt]")
		expect(redactDiagnostic("version 1.2.3")).toBe("version 1.2.3")
	})

	it("redacts Philippine mobile numbers with spaces or dashes", () => {
		expect(redactDiagnostic("call 09171234567 now")).toBe("call [redacted phone] now")
		expect(redactDiagnostic("call 0917-123-4567 now")).toBe("call [redacted phone] now")
		expect(redactDiagnostic("call +639171234567 now")).toBe("call [redacted phone] now")
		expect(redactDiagnostic("call +63 917 123 4567 now")).toBe("call [redacted phone] now")
		expect(redactDiagnostic("call (0917) 123-4567 now")).toBe("call [redacted phone] now")
		expect(redactDiagnostic("call 639171234567 now")).toBe("call [redacted phone] now")
		expect(redactDiagnostic("call +63(917) 123-4567 now")).toBe("call [redacted phone] now")
		expect(redactDiagnostic("year 2026")).toBe("year 2026")
	})

	it("still redacts a PEM block, an email, and a TIN", () => {
		const pem = "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----"
		expect(redactDiagnostic(`key ${pem}`)).toBe("key [redacted key]")
		expect(redactDiagnostic("mail ada@example.com")).toBe("mail [redacted email]")
		expect(redactDiagnostic("TIN 123-456-789")).toBe("TIN [redacted id]")
		expect(redactDiagnostic("TIN 123-456-789-012")).toBe("TIN [redacted id]")
		expect(redactDiagnostic("TIN 123456789012")).toBe("TIN [redacted id]")
	})
})

describe("diagnosticMessageAllowed", () => {
	it("allows our own error classes and ignores a copied name", () => {
		expect(diagnosticMessageAllowed(new TimestampError("UNREACHABLE", "down"))).toBe(true)
		expect(diagnosticMessageAllowed(new EncryptedKeyError("enp-custody", "kek mismatch"))).toBe(
			true
		)
		expect(diagnosticMessageAllowed(new CertificateError("MALFORMED", "bad cms"))).toBe(true)
		expect(diagnosticMessageAllowed(new PdfSanitizeError("PDF_ENCRYPTED"))).toBe(true)

		const spoofed = new Error('Passphrase="my secret phrase"')
		spoofed.name = "EncryptedKeyError"
		expect(diagnosticMessageAllowed(spoofed)).toBe(false)
		expect(diagnosticText(spoofed)).toBe("EncryptedKeyError")
		expect(diagnosticText(spoofed)).not.toContain("secret")
	})

	it("reads only the top stack frame under this package's src or dist", () => {
		const ours = new TypeError("push")
		ours.stack = "TypeError: push\n    at stamp (/app/packages/signing/src/timestamp.ts:12:4)"
		expect(diagnosticMessageAllowed(ours)).toBe(true)

		const libraryNamedTimestamp = new TypeError("library blew up")
		libraryNamedTimestamp.stack =
			"TypeError: library blew up\n    at timestamp (/app/node_modules/pdf-lib/dist/timestamp.js:1:1)\n    at stamp (/app/packages/signing/src/ltv.ts:20:1)"
		expect(diagnosticMessageAllowed(libraryNamedTimestamp)).toBe(false)

		const callerWrapsPdfLib = new TypeError("Ada Lovelace signed the deed")
		callerWrapsPdfLib.stack = [
			"TypeError: Ada Lovelace signed the deed",
			"    at complete (/app/apps/backend/src/qsign-signing.service.ts:10:1)",
			"    at draw (/app/node_modules/pdf-lib/src/api/PDFPage.js:4:1)",
			"    at stamp (/app/packages/signing/src/ltv.ts:20:1)",
		].join("\n")
		expect(diagnosticMessageAllowed(callerWrapsPdfLib)).toBe(false)
		expect(diagnosticText(callerWrapsPdfLib)).toBe("TypeError")
		expect(diagnosticText(callerWrapsPdfLib)).not.toContain("Ada Lovelace")

		const compiled = new TypeError('Passphrase="my secret phrase"')
		compiled.stack =
			"TypeError: Passphrase\n    at stamp (/app/packages/signing/dist/timestamp.js:12:4)"
		expect(diagnosticMessageAllowed(compiled)).toBe(true)
		expect(diagnosticText(compiled)).toContain("Passphrase=[redacted]")
		expect(diagnosticText(compiled)).not.toContain("my secret phrase")

		const installed = new TypeError("push of undefined")
		installed.stack =
			"TypeError: push of undefined\n    at stamp (/app/node_modules/@repo/signing/dist/ltv.js:40:2)"
		expect(diagnosticMessageAllowed(installed)).toBe(false)
		expect(diagnosticText(installed)).toBe("TypeError")
		expect(diagnosticText(installed)).not.toContain("push of undefined")

		const otherPackage = new TypeError("library secret phrase")
		otherPackage.stack =
			"TypeError: library secret phrase\n    at timestamp (/app/node_modules/pdf-lib/dist/timestamp.js:1:1)"
		expect(diagnosticMessageAllowed(otherPackage)).toBe(false)
		expect(diagnosticText(otherPackage)).not.toContain("library secret phrase")
		expect(diagnosticMessageAllowed(new TypeError("from the spec"))).toBe(false)
	})

	it("redacts an allowlisted message and omits a foreign one", () => {
		const allowed = new TimestampError("UNREACHABLE", '{"password":"x y"}')
		expect(diagnosticText(allowed)).toBe('{"password=[redacted]}')
		expect(diagnosticText(allowed)).not.toContain("x y")

		const foreign = new Error("Ada Lovelace signed the deed")
		expect(diagnosticText(foreign)).toBe("Error")
	})
})
