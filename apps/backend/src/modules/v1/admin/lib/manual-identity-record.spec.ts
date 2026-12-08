import {
	extractExpiryDateFromOcr,
	extractIdIssueDateFromOcr,
	extractIdPlaceOfIssueFromOcr,
	extractLegalNameFromOcr,
} from "@/services/hyperverge/hyperverge-kyc-ocr"
import { workflowKindFromTxnRaw } from "@/services/hyperverge/hyperverge-workflow"
import { isHypervergeTxnPermanentlySkipped } from "@/modules/v1/onboarding/lib/hyperverge-txn-not-found"
import { isAdminManualIdentityRaw } from "@/modules/v1/onboarding/lib/manual-identity-txn"
import { readIdNumberFromOcrJson } from "@/modules/v1/registry/lib/read-id-number-from-ocr-json"

import {
	buildManualIdentityOcrJson,
	buildManualIdentityRawResponse,
	manualIdTypeLabel,
	maskIdNumber,
	readManualIdTypeOption,
	validUntilDate,
} from "./manual-identity-record"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), update: jest.fn() },
}))

const input = {
	userId: "user-1",
	idType: "Philippine Postal ID" as const,
	idNumber: " PRN 1234 5678 ",
	dateOfIssue: "2023-03-14",
	placeOfIssue: " PHLPost Legazpi ",
	expiryKind: "dated" as const,
	validUntil: "2028-03-14",
	dateOfBirth: "1990-06-01",
	reason: "ID type not supported by HyperVerge",
	frontFileObjectId: "fo-front",
	skipLiveness: true,
}

describe("manual identity record", () => {
	const now = new Date("2026-12-07T12:00:00.000Z")

	it("stores the fields where the HyperVerge extractors read them, without a name", () => {
		const ocr = buildManualIdentityOcrJson(input, now)
		const merged = ocr.mergedFields as Record<string, unknown>
		expect(readIdNumberFromOcrJson(ocr)).toBe("PRN 1234 5678")
		expect(extractIdIssueDateFromOcr(merged)).toBe("2023-03-14")
		expect(extractIdPlaceOfIssueFromOcr(merged)).toBe("PHLPost Legazpi")
		expect(extractExpiryDateFromOcr(merged)).toBe("2028-03-14")
		expect(extractLegalNameFromOcr(merged)).toBeNull()
		expect(ocr.hvTransactionId).toBeNull()
		expect(ocr.source).toBe("admin_manual")
	})

	it("leaves out the expiry for a no-expiry ID", () => {
		const ocr = buildManualIdentityOcrJson(
			{ ...input, expiryKind: "none", validUntil: undefined },
			now
		)
		expect((ocr.mergedFields as Record<string, unknown>).expiryDate).toBeUndefined()
		expect(validUntilDate({ ...input, expiryKind: "none" })).toBeNull()
		expect(validUntilDate(input)?.toISOString()).toBe("2028-03-14T12:00:00.000Z")
	})

	it("marks the row so HyperVerge lookups and syncs skip it, as an onboarding ID", () => {
		const raw = buildManualIdentityRawResponse(input, "admin-1", now)
		expect(isAdminManualIdentityRaw(raw)).toBe(true)
		expect(isHypervergeTxnPermanentlySkipped(raw)).toBe(true)
		expect(workflowKindFromTxnRaw(raw)).toBe("onboarding")
		expect(raw.documentType).toBe("Philippine Postal ID")
		expect(isHypervergeTxnPermanentlySkipped({ workflowKind: "onboarding" })).toBe(false)
	})

	it("uses the free-text type for Other and round-trips the option", () => {
		const other = { ...input, idType: "other" as const, idTypeOther: " Barangay ID " }
		expect(manualIdTypeLabel(other)).toBe("Barangay ID")
		const raw = buildManualIdentityRawResponse(other, "admin-1", now)
		expect(readManualIdTypeOption(raw, "Barangay ID")).toEqual({
			idType: "other",
			idTypeOther: "Barangay ID",
		})
		expect(readManualIdTypeOption({}, "PRC ID")).toEqual({ idType: "PRC ID", idTypeOther: null })
		expect(readManualIdTypeOption({}, "Company ID")).toEqual({
			idType: "other",
			idTypeOther: "Company ID",
		})
	})

	it("masks the ID number for the audit trail", () => {
		expect(maskIdNumber("PRN 1234 5678")).toBe("****5678")
		expect(maskIdNumber("123")).toBe("****")
	})
})
