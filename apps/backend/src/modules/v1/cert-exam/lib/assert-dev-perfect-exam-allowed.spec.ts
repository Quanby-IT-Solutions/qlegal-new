import { ORPCError } from "@orpc/server"

import { assertDevPerfectExamAllowed } from "./assert-dev-perfect-exam-allowed"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		readonly code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? "ORPCError")
			this.code = code
		}
	},
}))

describe("assertDevPerfectExamAllowed (CFG-3)", () => {
	it("throws in production even when the dev-assist flag is set", () => {
		expect(() =>
			assertDevPerfectExamAllowed({ nodeEnv: "production", devAssistFlag: "true" })
		).toThrow(ORPCError)
		try {
			assertDevPerfectExamAllowed({ nodeEnv: "production", devAssistFlag: "true" })
		} catch (error) {
			expect(error).toMatchObject({
				code: "FORBIDDEN",
				message: "Dev-perfect exam is permanently disabled in production.",
			})
		}
	})

	it("throws in production when the flag is unset", () => {
		expect(() =>
			assertDevPerfectExamAllowed({ nodeEnv: "production", devAssistFlag: undefined })
		).toThrow(ORPCError)
	})

	it("allows the assist in development when the flag is explicitly set", () => {
		expect(() =>
			assertDevPerfectExamAllowed({ nodeEnv: "development", devAssistFlag: "true" })
		).not.toThrow()
	})

	it("throws in development when the flag is not set", () => {
		expect(() =>
			assertDevPerfectExamAllowed({ nodeEnv: "development", devAssistFlag: undefined })
		).toThrow(ORPCError)
		try {
			assertDevPerfectExamAllowed({ nodeEnv: "development", devAssistFlag: undefined })
		} catch (error) {
			expect(error).toMatchObject({
				code: "FORBIDDEN",
				message: 'Dev-perfect exam requires CERT_EXAM_DEV_ASSIST="true".',
			})
		}
	})

	it("does not treat an unset NODE_ENV as production", () => {
		expect(() =>
			assertDevPerfectExamAllowed({ nodeEnv: undefined, devAssistFlag: "true" })
		).not.toThrow()
	})
})
