import { describe, expect, it } from "vitest"

import {
	approveCtcFormError,
	ctcEdstError,
	ctcFeeError,
	denyCtcFormError,
	EMPTY_APPROVE_CTC_FORM,
	EMPTY_DENY_CTC_FORM,
	linesToList,
	toApproveCtcInput,
	toDenyCtcInput,
	toggleValue,
} from "./ctc-decision-form"

describe("RON-125 decision forms", () => {
	it("requires verification results and records approved before approving", () => {
		expect(approveCtcFormError(EMPTY_APPROVE_CTC_FORM)).toMatch(/commission verification/)
		const form = {
			...EMPTY_APPROVE_CTC_FORM,
			commissionVerification: ["valid_on_notarization_date" as const],
			recordVerification: ["enb_entry_matched" as const],
			recordsApproved: ["other" as const],
		}
		expect(approveCtcFormError(form)).toMatch(/other record/)
		expect(approveCtcFormError({ ...form, recordsApprovedOther: "Audit trail" })).toBeNull()
		expect(
			approveCtcFormError({
				...form,
				recordsApprovedOther: "x",
				commissionValidFrom: "2027-01-01",
				commissionValidTo: "2026-01-01",
			})
		).toMatch(/ends before it starts/)
	})

	it("builds the approve payload", () => {
		expect(
			toApproveCtcInput("r1", {
				...EMPTY_APPROVE_CTC_FORM,
				commissionVerification: ["referred_to_oena"],
				recordVerification: ["enb_entry_matched"],
				recordsApproved: ["enb_entry"],
				recordsApprovedOther: "ignored",
				additionalAttachments: "Receipt\n\n Other file ",
			})
		).toEqual({
			id: "r1",
			commissionVerification: ["referred_to_oena"],
			commissionValidFrom: null,
			commissionValidTo: null,
			recordVerification: ["enb_entry_matched"],
			recordsApproved: ["enb_entry"],
			recordsApprovedOther: null,
			additionalAttachments: ["Receipt", "Other file"],
		})
	})

	it("blocks a denial without a reason, Other text or an explanation", () => {
		expect(denyCtcFormError(EMPTY_DENY_CTC_FORM)).toBe("Pick at least one reason.")
		expect(denyCtcFormError({ ...EMPTY_DENY_CTC_FORM, reasons: ["other"] })).toBe(
			"Specify the other reason."
		)
		expect(denyCtcFormError({ ...EMPTY_DENY_CTC_FORM, reasons: ["lack_of_authorization"] })).toBe(
			"Explain the decision."
		)
		const ok = {
			...EMPTY_DENY_CTC_FORM,
			reasons: ["lack_of_authorization" as const],
			explanation: "x",
		}
		expect(denyCtcFormError(ok)).toBeNull()
		expect(
			toDenyCtcInput("r1", { ...ok, additionalRequirements: "1\n2" }).additionalRequirements
		).toEqual(["1", "2"])
	})

	it("toggles values and splits lines", () => {
		expect(toggleValue(["a"], "b", true)).toEqual(["a", "b"])
		expect(toggleValue(["a", "b"], "a", false)).toEqual(["b"])
		expect(linesToList(" a \r\n\nb")).toEqual(["a", "b"])
	})

	it("accepts only a whole peso fee above ₱0 (RON-126)", () => {
		expect(ctcFeeError("")).toBe("Enter the fee.")
		expect(ctcFeeError("0")).toMatch(/above ₱0/)
		expect(ctcFeeError("12.5")).toMatch(/whole peso/)
		expect(ctcFeeError("500")).toBeNull()
	})
})

describe("ctcEdstError (RON-223)", () => {
	it("requires a stamp, a per-stamp amount above ₱0 and an ATC code", () => {
		expect(ctcEdstError(0, { amountPhp: "30", atcCode: "DS114" })).toBe(
			"Attach at least 1 eDST stamp."
		)
		expect(ctcEdstError(1, { amountPhp: "", atcCode: "DS114" })).toBe(
			"Enter the eDST amount per stamp."
		)
		expect(ctcEdstError(1, { amountPhp: "0", atcCode: "DS114" })).toBe(
			"Enter the eDST amount per stamp."
		)
		expect(ctcEdstError(1, { amountPhp: "30", atcCode: "" })).toBe("Enter the eDST ATC code.")
		expect(ctcEdstError(1, undefined)).toBe("Enter the eDST amount per stamp.")
		expect(ctcEdstError(2, { amountPhp: "30", atcCode: "DS114" })).toBeNull()
	})
})
