import { describe, expect, it } from "vitest"

import { resolveAccountRoleBadge } from "../auth-profile/resolve-account-role-badge.js"
import { IntegrationCommissionCertificateStatusEnum } from "../external-api/external-api.schema.js"
import { LobbyCheckResultSchema } from "../sessions/sessions.schema.js"
import {
	AdminListEnpCommissionCertificatesInputSchema,
	AdminRevokeEnpCommissionCertificateSchema,
	AdminVerifyNpnCommissionResultSchema,
	AdminVerifyNpnCommissionSchema,
	EnpCommissionCertificateStatusEnum,
} from "./enp-commission-certificates.schema.js"

describe("T-007 commission certificate contracts", () => {
	it("adds revoked to the status, list filter and integration enums", () => {
		expect(EnpCommissionCertificateStatusEnum.parse("revoked")).toBe("revoked")
		expect(AdminListEnpCommissionCertificatesInputSchema.parse({ status: "revoked" }).status).toBe(
			"revoked"
		)
		expect(IntegrationCommissionCertificateStatusEnum.parse("revoked")).toBe("revoked")
	})

	describe("revoke input", () => {
		const base = { userId: "enp_1", expectedRevision: "4" }

		it("trims the reason and requires 1–500 characters", () => {
			expect(
				AdminRevokeEnpCommissionCertificateSchema.parse({ ...base, reason: "  Mismatch  " }).reason
			).toBe("Mismatch")
			expect(
				AdminRevokeEnpCommissionCertificateSchema.parse({ ...base, reason: "x".repeat(500) }).reason
			).toHaveLength(500)
		})

		it("refuses blank, whitespace and over-long reasons with the dialog's words", () => {
			const blank = AdminRevokeEnpCommissionCertificateSchema.safeParse({ ...base, reason: "   " })
			expect(blank.success).toBe(false)
			expect(blank.error?.issues[0]?.message).toBe("Enter a reason. Spaces alone don't count.")
			const long = AdminRevokeEnpCommissionCertificateSchema.safeParse({
				...base,
				reason: "x".repeat(501),
			})
			expect(long.error?.issues[0]?.message).toBe("Keep the reason to 500 characters or fewer.")
		})

		it("requires the revision token", () => {
			expect(
				AdminRevokeEnpCommissionCertificateSchema.safeParse({ userId: "enp_1", reason: "x" })
					.success
			).toBe(false)
		})
	})

	describe("NPN lookup input", () => {
		it("trims and upper-cases the NPN", () => {
			expect(AdminVerifyNpnCommissionSchema.parse({ npn: " npn-2025-012345 " }).npn).toBe(
				"NPN-2025-012345"
			)
			expect(AdminVerifyNpnCommissionSchema.parse({ npn: "2019-12" }).npn).toBe("2019-12")
		})

		it("refuses a malformed NPN or Roll with the panel's words", () => {
			const npn = AdminVerifyNpnCommissionSchema.safeParse({ npn: "hello" })
			expect(npn.error?.issues[0]?.message).toBe("Enter an NPN like NPN-2025-012345 or 2019-12.")
			const sevenDigits = AdminVerifyNpnCommissionSchema.safeParse({ npn: "2019-12", rollNo: "1234567" })
			expect(sevenDigits.success).toBe(true)
			const roll = AdminVerifyNpnCommissionSchema.safeParse({ npn: "2019-12", rollNo: "12a" })
			expect(roll.error?.issues[0]?.message).toBe("Use digits only.")
		})
	})

	it("allows only status-and-time results, with any status word", () => {
		expect(
			AdminVerifyNpnCommissionResultSchema.parse({
				kind: "verified_status",
				scStatus: "under review",
				checkedAt: "2026-11-17T01:52:00.000Z",
			})
		).toMatchObject({ scStatus: "under review" })
		expect(AdminVerifyNpnCommissionResultSchema.parse({ kind: "needs_roll" })).toEqual({
			kind: "needs_roll",
		})
	})

	it("adds the notarization_unavailable lobby answer", () => {
		expect(
			LobbyCheckResultSchema.parse({ kind: "notarization_unavailable", detail: "Contact support." })
		).toMatchObject({ kind: "notarization_unavailable" })
	})

	it("reads a revoked certificate as Lawyer on the badge", () => {
		const credentials = {
			hasEnpProfile: true,
			courseCompletedAt: "2026-01-01T00:00:00.000Z",
			rollNumber: "65432",
			npnCommissionNo: "NPN-2025-012345",
			commissionValidUntil: "2030-01-01",
			scCommissionStatus: "active",
		}
		// The same credentials with an approved certificate are an ENP, so the status decides it.
		expect(
			resolveAccountRoleBadge({ ...credentials, commissionCertificateStatus: "approved" } as never)
		).toBe("enp")
		expect(
			resolveAccountRoleBadge({ ...credentials, commissionCertificateStatus: "revoked" } as never)
		).toBe("lawyer")
	})
})
