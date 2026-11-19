import { describe, expect, it } from "vitest"

import { diagnosticMessageAllowed, redactDiagnostic } from "./redact-diagnostic.js"
import { TimestampError } from "./timestamp.js"

describe("redactDiagnostic", () => {
	it("swallows a quoted passphrase, including the exact QA case", () => {
		expect(redactDiagnostic('Passphrase="my secret phrase"')).toBe("Passphrase=[redacted]")
		expect(redactDiagnostic("password='two words here'")).toBe("password=[redacted]")
		expect(redactDiagnostic("token=abc")).toBe("token=[redacted]")
	})

	it("redacts a bare base64 run of 40 or more characters", () => {
		const kek = "A".repeat(44)
		expect(redactDiagnostic(`kek bytes ${kek}`)).toBe("kek bytes [redacted]")
		expect(redactDiagnostic(`short ${"A".repeat(39)}`)).toContain("A".repeat(39))
	})

	it("redacts a hex run of 64 or more characters", () => {
		const hex = "ab".repeat(32)
		expect(redactDiagnostic(`digest ${hex}`)).toBe("digest [redacted]")
		// 39 hex characters is also under the 40-character base64 threshold.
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
		expect(redactDiagnostic("year 2026")).toBe("year 2026")
	})

	it("still redacts a PEM block, an email, and a TIN", () => {
		const pem = "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----"
		expect(redactDiagnostic(`key ${pem}`)).toBe("key [redacted key]")
		expect(redactDiagnostic("mail ada@example.com")).toBe("mail [redacted email]")
		expect(redactDiagnostic("TIN 123-456-789")).toBe("TIN [redacted id]")
	})
})

describe("diagnosticMessageAllowed", () => {
	it("allows our timestamp, certificate, and encrypted-key classes", () => {
		expect(diagnosticMessageAllowed(new TimestampError("UNREACHABLE", "down"))).toBe(true)
		const encrypted = new Error("kek mismatch")
		encrypted.name = "EncryptedKeyError"
		expect(diagnosticMessageAllowed(encrypted)).toBe(true)
		const certificate = new Error("bad cms")
		certificate.name = "CertificateError"
		expect(diagnosticMessageAllowed(certificate)).toBe(true)
	})

	it("allows a stack frame inside the signing modules and nothing else", () => {
		const ours = new TypeError("push")
		ours.stack = "TypeError: push\n    at stamp (/app/packages/signing/src/timestamp.ts:12:4)"
		expect(diagnosticMessageAllowed(ours)).toBe(true)

		const foreign = new TypeError("Ada Lovelace signed the deed")
		foreign.stack =
			"TypeError: Ada Lovelace\n    at draw (/app/packages/notarial-pdf/src/document-page-frame.ts:4:1)"
		expect(diagnosticMessageAllowed(foreign)).toBe(false)
		expect(diagnosticMessageAllowed(new TypeError("from the spec"))).toBe(false)
	})
})
