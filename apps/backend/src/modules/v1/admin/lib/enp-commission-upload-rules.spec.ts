import { ConflictException } from "@nestjs/common"

import { assertAdminCertificateUploadAllowed } from "./enp-commission-certificates"

jest.mock("@/common/database/database.client", () => ({ db: {} }))
jest.mock("@/config/env.config", () => ({
	env: new Proxy({}, { get: () => undefined }),
	publicAppUrl: () => "http://localhost:3000",
}))

const REVOKED_AT = new Date("2026-11-10T02:00:00.000Z")

function refusal(fn: () => void): Record<string, unknown> | null {
	try {
		fn()
		return null
	} catch (error) {
		expect(error).toBeInstanceOf(ConflictException)
		return (error as ConflictException).getResponse() as Record<string, unknown>
	}
}

const flags = { replace: false, clearRevocation: false }

describe("admin upload on behalf: clearRevocation (Ken, T-007 review)", () => {
	it.each([
		["revoked", REVOKED_AT],
		["revoked", null],
		["rejected", REVOKED_AT],
	] as const)("a %s certificate needs clearRevocation (revokedAt %s)", (status, revokedAt) => {
		expect(
			refusal(() => assertAdminCertificateUploadAllowed({ status, revision: 7, revokedAt }, flags))
		).toEqual({
			message:
				"This user's certificate is revoked. Confirm you understand the upload clears the revocation.",
			code: "commission_certificate_revocation_clear_required",
			currentStatus: status,
			currentRevision: "7",
		})
		expect(
			refusal(() =>
				assertAdminCertificateUploadAllowed(
					{ status, revision: 7, revokedAt },
					{ ...flags, clearRevocation: true }
				)
			)
		).toBeNull()
	})

	it("a pending replacement under an active revocation needs both flags", () => {
		const state = { status: "pending" as const, revision: 2, revokedAt: REVOKED_AT }
		expect(
			refusal(() => assertAdminCertificateUploadAllowed(state, { ...flags, replace: true }))
		).toMatchObject({ code: "commission_certificate_revocation_clear_required" })
		expect(
			refusal(() => assertAdminCertificateUploadAllowed(state, { ...flags, clearRevocation: true }))
		).toMatchObject({ code: "commission_certificate_replace_required" })
		expect(
			refusal(() =>
				assertAdminCertificateUploadAllowed(state, { replace: true, clearRevocation: true })
			)
		).toBeNull()
	})

	it("does not ask for clearRevocation without an active revocation", () => {
		for (const status of ["none", "rejected"] as const) {
			expect(
				refusal(() =>
					assertAdminCertificateUploadAllowed({ status, revision: 1, revokedAt: null }, flags)
				)
			).toBeNull()
		}
	})

	it("checks the expected revision first", () => {
		expect(
			refusal(() =>
				assertAdminCertificateUploadAllowed(
					{ status: "revoked", revision: 7, revokedAt: REVOKED_AT },
					{ ...flags, expectedRevision: "6" }
				)
			)
		).toMatchObject({ code: "commission_certificate_changed" })
	})
})
