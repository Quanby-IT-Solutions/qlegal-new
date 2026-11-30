import { describe, expect, it } from "vitest"

import {
	commissionNotarizationGaps,
	formatCannotNotarizeReason,
} from "./commission-notarization-gaps.js"
import {
	ADMIN_CERTIFICATE_UPLOAD_REVOCATION_CLEAR_REQUIRED,
	AdminListEnpCommissionCertificatesInputSchema,
	AdminUploadEnpCommissionCertificateFieldsSchema,
} from "./enp-commission-certificates.schema.js"

const NOW = new Date("2026-11-17T03:00:00.000Z")
const complete = {
	rollNo: "65432",
	npnCommissionNo: "NPN-2025-012345",
	commissionValidUntil: "2027-12-31",
	scCommissionStatus: "active",
}

describe("Can't notarize reason (T-007 upload on behalf)", () => {
	it("is null when Roll, NPN, validity and SC status are all fine", () => {
		expect(formatCannotNotarizeReason(commissionNotarizationGaps(complete, NOW))).toBeNull()
		expect(
			formatCannotNotarizeReason(
				commissionNotarizationGaps({ ...complete, scCommissionStatus: null }, NOW)
			)
		).toBeNull()
	})

	it("lists exactly the missing Roll, NPN and validity", () => {
		const gaps = commissionNotarizationGaps(
			{ rollNo: " ", npnCommissionNo: null, commissionValidUntil: null, scCommissionStatus: null },
			NOW
		)
		expect(gaps.missing).toEqual(["Roll number", "NPN number", "Validity date"])
		expect(formatCannotNotarizeReason(gaps)).toBe(
			"Can't notarize: missing Roll number, NPN number, Validity date"
		)
		expect(
			formatCannotNotarizeReason(
				commissionNotarizationGaps({ ...complete, npnCommissionNo: "" }, NOW)
			)
		).toBe("Can't notarize: missing NPN number")
	})

	it("names an expired validity and a blocking SC status", () => {
		expect(
			formatCannotNotarizeReason(
				commissionNotarizationGaps(
					{ ...complete, commissionValidUntil: "2026-11-16", scCommissionStatus: " Suspended " },
					NOW
				)
			)
		).toBe("Can't notarize: validity expired; SC status suspended")
		expect(
			formatCannotNotarizeReason(
				commissionNotarizationGaps(
					{ ...complete, rollNo: null, scCommissionStatus: "revoked" },
					NOW
				)
			)
		).toBe("Can't notarize: missing Roll number; SC status revoked")
	})

	it("counts the validity day itself as still valid until it ends (UTC, like the guard)", () => {
		expect(
			commissionNotarizationGaps({ ...complete, commissionValidUntil: "2026-11-17" }, NOW)
				.validityExpired
		).toBe(false)
	})

	it("does not treat an unrecognised SC word as blocking", () => {
		expect(
			commissionNotarizationGaps({ ...complete, scCommissionStatus: "under review" }, NOW)
				.scStatusBlocked
		).toBeNull()
	})
})

describe("upload on behalf fields", () => {
	it("needs only the user; replace defaults to false", () => {
		expect(AdminUploadEnpCommissionCertificateFieldsSchema.parse({ userId: "u1" })).toEqual({
			userId: "u1",
			replace: false,
			clearRevocation: false,
		})
	})

	it("reads the multipart clearRevocation flag", () => {
		expect(
			AdminUploadEnpCommissionCertificateFieldsSchema.parse({
				userId: "u1",
				clearRevocation: "true",
			}).clearRevocation
		).toBe(true)
		expect(
			AdminUploadEnpCommissionCertificateFieldsSchema.parse({
				userId: "u1",
				clearRevocation: false,
			}).clearRevocation
		).toBe(false)
		expect(
			AdminUploadEnpCommissionCertificateFieldsSchema.safeParse({
				userId: "u1",
				clearRevocation: "yes",
			}).success
		).toBe(false)
		expect(ADMIN_CERTIFICATE_UPLOAD_REVOCATION_CLEAR_REQUIRED).toBe(
			"commission_certificate_revocation_clear_required"
		)
	})

	it("reads the multipart replace flag", () => {
		expect(
			AdminUploadEnpCommissionCertificateFieldsSchema.parse({ userId: "u1", replace: "true" })
				.replace
		).toBe(true)
		expect(
			AdminUploadEnpCommissionCertificateFieldsSchema.parse({ userId: "u1", replace: "false" })
				.replace
		).toBe(false)
		expect(
			AdminUploadEnpCommissionCertificateFieldsSchema.safeParse({ userId: "u1", replace: "yes" })
				.success
		).toBe(false)
	})

	it("refuses a missing user", () => {
		const r = AdminUploadEnpCommissionCertificateFieldsSchema.safeParse({ userId: " " })
		expect(r.error?.issues[0]?.message).toBe("Choose the user to upload for.")
	})

	it("lets the admin list filter users with no certificate", () => {
		expect(AdminListEnpCommissionCertificatesInputSchema.parse({ status: "none" }).status).toBe(
			"none"
		)
	})
})
