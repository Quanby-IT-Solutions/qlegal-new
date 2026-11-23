import { z } from "zod"

import { qsignRemoteEnvMessages, type QsignRemoteEnvInput } from "./qsign-remote-env"

const provider = z.enum(["docusign", "doconchain", "qsign", "qsign-remote"]).default("doconchain")

const schema = z
	.object({
		DOCUMENT_SIGNING_PROVIDER: provider,
		QSIGN_API_BASE_URL: z.string().optional(),
		QSIGN_API_CLIENT_CERT_PEM: z.string().optional(),
		QSIGN_API_CLIENT_CERT_PEM_FILE: z.string().optional(),
		QSIGN_API_CLIENT_KEY_PEM: z.string().optional(),
		QSIGN_API_CLIENT_KEY_PEM_FILE: z.string().optional(),
		QSIGN_API_CA_PEM: z.string().optional(),
		QSIGN_API_CA_PEM_FILE: z.string().optional(),
	})
	.superRefine((data, ctx) => {
		for (const message of qsignRemoteEnvMessages(data)) {
			ctx.addIssue({ code: "custom", message })
		}
	})

const secretPem = "SENTINEL_PEM_VALUE_DO_NOT_LEAK"
const secretUrl = "http://qsign-remote.example/secret-path"

function messagesOf(input: QsignRemoteEnvInput): string[] {
	const parsed = schema.safeParse(input)
	if (parsed.success) return []
	return parsed.error.issues.map(issue => issue.message)
}

describe("qsign remote env schema", () => {
	it("ignores remote variables unless the provider is qsign-remote", () => {
		for (const DOCUMENT_SIGNING_PROVIDER of ["qsign", "docusign", "doconchain", undefined]) {
			expect(
				messagesOf({
					DOCUMENT_SIGNING_PROVIDER,
					QSIGN_API_BASE_URL: secretUrl,
				})
			).toEqual([])
		}
	})

	it("names missing variables and does not repeat their values", () => {
		const messages = messagesOf({
			DOCUMENT_SIGNING_PROVIDER: "qsign-remote",
			QSIGN_API_BASE_URL: secretUrl,
			QSIGN_API_CLIENT_CERT_PEM: secretPem,
		})
		const text = messages.join("\n")
		expect(text).toContain("QSIGN_API_BASE_URL must be an https URL")
		expect(text).toContain("QSIGN_API_CLIENT_KEY_PEM or QSIGN_API_CLIENT_KEY_PEM_FILE")
		expect(text).toContain("QSIGN_API_CA_PEM or QSIGN_API_CA_PEM_FILE")
		expect(text).not.toContain("QSIGN_API_CLIENT_CERT_PEM or")
		expect(text).not.toContain(secretPem)
		expect(text).not.toContain(secretUrl)
		expect(text).not.toContain("secret-path")
	})

	it("accepts https plus a PEM or its _FILE path", () => {
		expect(
			messagesOf({
				DOCUMENT_SIGNING_PROVIDER: "qsign-remote",
				QSIGN_API_BASE_URL: "https://qsign.example/private",
				QSIGN_API_CLIENT_CERT_PEM_FILE: "/var/run/cert",
				QSIGN_API_CLIENT_KEY_PEM: secretPem,
				QSIGN_API_CA_PEM_FILE: "/var/run/ca",
			})
		).toEqual([])
	})

	it("fails a real env load for qsign-remote and accepts qsign", () => {
		const snapshot = { ...process.env }
		const sentinel = "SENTINEL_PEM_VALUE_DO_NOT_LEAK"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.DATABASE_URL ??= "postgres://127.0.0.1:5432/qlegal_qua729_test"
		process.env.BETTER_AUTH_SECRET ??= "test-only-not-a-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		process.env.NODE_ENV ??= "test"
		try {
			process.env.DOCUMENT_SIGNING_PROVIDER = "qsign-remote"
			process.env.QSIGN_API_BASE_URL = secretUrl
			process.env.QSIGN_API_CLIENT_CERT_PEM = sentinel
			delete process.env.QSIGN_API_CLIENT_CERT_PEM_FILE
			delete process.env.QSIGN_API_CLIENT_KEY_PEM
			delete process.env.QSIGN_API_CLIENT_KEY_PEM_FILE
			delete process.env.QSIGN_API_CA_PEM
			delete process.env.QSIGN_API_CA_PEM_FILE
			jest.resetModules()
			let failed: Error | undefined
			jest.isolateModules(() => {
				try {
					require("@/config/env.config")
				} catch (error) {
					failed = error as Error
				}
			})
			expect(failed?.message).toContain("QSIGN_API_BASE_URL must be an https URL")
			expect(failed?.message).toContain("QSIGN_API_CLIENT_KEY_PEM or QSIGN_API_CLIENT_KEY_PEM_FILE")
			expect(failed?.message).not.toContain(sentinel)
			expect(failed?.message).not.toContain(secretUrl)

			process.env.DOCUMENT_SIGNING_PROVIDER = "qsign"
			delete process.env.QSIGN_API_BASE_URL
			delete process.env.QSIGN_API_CLIENT_CERT_PEM
			jest.resetModules()
			let qsignFailed: Error | undefined
			jest.isolateModules(() => {
				try {
					require("@/config/env.config")
				} catch (error) {
					qsignFailed = error as Error
				}
			})
			expect(qsignFailed).toBeUndefined()
		} finally {
			for (const key of Object.keys(process.env)) {
				if (!(key in snapshot)) delete process.env[key]
			}
			for (const [key, value] of Object.entries(snapshot)) {
				if (value === undefined) delete process.env[key]
				else process.env[key] = value
			}
			jest.resetModules()
		}
	})
})
