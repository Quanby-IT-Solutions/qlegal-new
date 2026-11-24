import { describe, expect, it } from "vitest"

import { completeQsignSignatureRequestFromSignerFlow } from "./qsign-signing.assent.js"
import { qsignSigningContract } from "./qsign-signing.contract.js"
import {
	AutoFillSigningFieldsResultSchema,
	AutoFillSigningFieldsSchema,
	ClearSigningFieldSchema,
	CompleteQsignSignatureRequestSchema,
	DeleteSavedSignatureResultSchema,
	DeleteSavedSignatureSchema,
	NotarySignsLastErrorDataSchema,
	NotYourTurnErrorDataSchema,
	QsignStepUpErrorDataSchema,
	ReassignSignerEmailResultSchema,
	ReassignSignerEmailSchema,
	RotateSigningFieldSchema,
	SavedSignatureSchema,
	SavedSignaturesSchema,
	SaveSavedSignatureSchema,
	SignAllSigningFieldsSchema,
} from "./qsign-signing.schema.js"

describe("CompleteQsignSignatureRequest", () => {
	it("keeps assentVersionId through zod parsing", () => {
		const parsed = CompleteQsignSignatureRequestSchema.parse({
			assentVersionId: "policy-v3",
			mfaCode: "123456",
		})
		expect(parsed).toEqual({ assentVersionId: "policy-v3", mfaCode: "123456" })
		expect(parsed.assentVersionId).toBe("policy-v3")
	})

	it("maps SignerFlow assentVersionId and drops assentPresentationId", () => {
		const mapped = completeQsignSignatureRequestFromSignerFlow({
			assentVersionId: "notario-ph-by-qlegal-assent-v1",
			assentPresentationId: "upstream-presentation",
			mfaCode: "123456",
			p12Base64: "QUJD",
			passphrase: "phrase value",
		})
		expect(mapped).toEqual({
			assentVersionId: "notario-ph-by-qlegal-assent-v1",
			mfaCode: "123456",
			p12Base64: "QUJD",
			passphrase: "phrase value",
		})
		expect(mapped.assentVersionId).toBe("notario-ph-by-qlegal-assent-v1")
		expect(mapped).not.toHaveProperty("assentPresentationId")
	})

	it("strips the upstream assentPresentationId name and keeps assentVersionId", () => {
		const parsed = CompleteQsignSignatureRequestSchema.parse({
			assentVersionId: "policy-v3",
			assentPresentationId: "upstream-presentation",
			p12Base64: "QUJD",
			passphrase: "phrase value",
		})
		expect(parsed).toEqual({
			assentVersionId: "policy-v3",
			p12Base64: "QUJD",
			passphrase: "phrase value",
		})
		expect(parsed).not.toHaveProperty("assentPresentationId")
	})

	it("exposes the step-up and notary-last error data the handlers return", () => {
		expect(QsignStepUpErrorDataSchema.parse({ code: "STEP_UP_REQUIRED", stepUp: true })).toEqual({
			code: "STEP_UP_REQUIRED",
			stepUp: true,
		})
		expect(
			NotarySignsLastErrorDataSchema.parse({
				code: "NOTARY_SIGNS_LAST",
				otherSignersPending: true,
			})
		).toEqual({ code: "NOTARY_SIGNS_LAST", otherSignersPending: true })
		expect(
			NotYourTurnErrorDataSchema.parse({ code: "NOT_YOUR_TURN", waitingFor: ["Maria Santos"] })
		).toEqual({ code: "NOT_YOUR_TURN", waitingFor: ["Maria Santos"] })
		expect(() =>
			NotYourTurnErrorDataSchema.parse({ code: "NOT_YOUR_TURN", waitingFor: [] })
		).toThrow()
		expect(qsignSigningContract.completeSigning).toBeDefined()
		expect(qsignSigningContract.signSigningField).toBeDefined()
		expect(qsignSigningContract.declineSigning).toBeDefined()
	})
})

describe("SignAllSigningFields (QUA-620)", () => {
	const base = {
		scope: { kind: "quicksign", quicksignProjectId: "project-1" },
		signatureType: "typed",
		signatureValue: "Elena Reyes",
		assentVersionId: "policy-v3",
	}

	it("takes one mark, one assent and an optional email code, and has no field ids", () => {
		const parsed = SignAllSigningFieldsSchema.parse({ ...base, mfaCode: "123456" })
		expect(parsed).toMatchObject({ assentVersionId: "policy-v3", mfaCode: "123456" })
		expect(parsed).not.toHaveProperty("fieldId")
	})

	it("requires the assent version and a non-empty mark", () => {
		expect(SignAllSigningFieldsSchema.safeParse({ ...base, assentVersionId: " " }).success).toBe(
			false
		)
		expect(SignAllSigningFieldsSchema.safeParse({ ...base, signatureValue: "" }).success).toBe(
			false
		)
		const { assentVersionId: _omit, ...withoutAssent } = base
		expect(SignAllSigningFieldsSchema.safeParse(withoutAssent).success).toBe(false)
	})

	it("is a separate procedure from per-field signing", () => {
		expect(qsignSigningContract.signAllSigningFields).toBeDefined()
		expect(qsignSigningContract.signSigningField).toBeDefined()
	})
})

describe("AutoFillSigningFields and ClearSigningField", () => {
	const scope = { kind: "quicksign", quicksignProjectId: "project-1" }

	it("signs from one field and needs no assent or email code", () => {
		const parsed = AutoFillSigningFieldsSchema.parse({
			scope,
			fieldId: "field-1",
			signatureType: "typed",
			signatureValue: "Elena Reyes",
		})
		expect(parsed).toMatchObject({ fieldId: "field-1", signatureValue: "Elena Reyes" })
		expect(parsed).not.toHaveProperty("assentVersionId")
		expect(
			AutoFillSigningFieldsSchema.safeParse({
				scope,
				signatureType: "typed",
				signatureValue: "Elena Reyes",
			}).success
		).toBe(false)
	})

	it("always reports at least the field that was signed", () => {
		expect(
			AutoFillSigningFieldsResultSchema.safeParse({ batchId: null, signedFieldIds: [], fields: [] })
				.success
		).toBe(false)
		expect(
			AutoFillSigningFieldsResultSchema.safeParse({
				batchId: null,
				signedFieldIds: ["field-1"],
				fields: [],
			}).success
		).toBe(true)
	})

	it("clears one field by id", () => {
		expect(ClearSigningFieldSchema.safeParse({ scope, fieldId: "field-1" }).success).toBe(true)
		expect(ClearSigningFieldSchema.safeParse({ scope, fieldId: " " }).success).toBe(false)
	})

	it("exposes both procedures next to per-field signing", () => {
		expect(qsignSigningContract.autoFillSigningFields).toBeDefined()
		expect(qsignSigningContract.clearSigningField).toBeDefined()
	})
})

describe("RotateSigningField", () => {
	const scope = { kind: "quicksign" as const, quicksignProjectId: "project-1" }

	it("accepts the four 90° steps", () => {
		for (const rotation of [0, 90, 180, 270]) {
			expect(
				RotateSigningFieldSchema.safeParse({ scope, fieldId: "field-1", rotation }).success
			).toBe(true)
		}
	})

	it("refuses any other angle and a blank field id", () => {
		expect(
			RotateSigningFieldSchema.safeParse({ scope, fieldId: "field-1", rotation: 45 }).success
		).toBe(false)
		expect(
			RotateSigningFieldSchema.safeParse({ scope, fieldId: "field-1", rotation: "90" }).success
		).toBe(false)
		expect(RotateSigningFieldSchema.safeParse({ scope, fieldId: " ", rotation: 90 }).success).toBe(
			false
		)
	})

	it("is its own procedure", () => {
		expect(qsignSigningContract.rotateSigningField).toBeDefined()
	})
})

describe("ReassignSignerEmail (QUA-713)", () => {
	it("is a POST on the qsign-signing contract, not the legacy QuickSign finalize path", () => {
		const route = qsignSigningContract.reassignSignerEmail["~orpc"].route
		expect(route.method).toBe("POST")
		expect(route.path).toBe("/qsign-signing/signers/reassign-email")
	})

	it("normalizes the new address the same way the domain stores it", () => {
		const parsed = ReassignSignerEmailSchema.parse({
			quicksignProjectId: "project-1",
			recipientId: "slot-1",
			newEmail: "  Principal@Example.COM ",
			reason: "  mistyped  ",
		})
		expect(parsed.newEmail).toBe("principal@example.com")
		expect(parsed.reason).toBe("mistyped")
	})

	it("requires the project, the recipient and an address, and keeps the reason optional", () => {
		expect(
			ReassignSignerEmailSchema.safeParse({
				quicksignProjectId: "project-1",
				recipientId: "slot-1",
				newEmail: "principal@example.com",
			}).success
		).toBe(true)
		for (const bad of [
			{ recipientId: "slot-1", newEmail: "principal@example.com" },
			{ quicksignProjectId: "project-1", newEmail: "principal@example.com" },
			{ quicksignProjectId: "project-1", recipientId: "slot-1" },
			{ quicksignProjectId: "", recipientId: "slot-1", newEmail: "principal@example.com" },
			{ quicksignProjectId: "project-1", recipientId: "slot-1", newEmail: "no" },
		]) {
			expect(ReassignSignerEmailSchema.safeParse(bad).success).toBe(false)
		}
	})

	it("returns the slot and one invite link, and never a bare token field", () => {
		const parsed = ReassignSignerEmailResultSchema.parse({
			recipientId: "slot-1",
			oldEmail: "principal1@example.com",
			newEmail: "principal@example.com",
			accessGeneration: 2,
			inviteUrl: "https://app.example/quicksign?recipientId=slot-1&inviteToken=x",
			noticesSent: true,
		})
		expect(parsed.recipientId).toBe("slot-1")
		// QUA-715: the caller learns whether the two notices actually went out.
		expect(parsed.noticesSent).toBe(true)
		expect(Object.keys(ReassignSignerEmailResultSchema.shape)).not.toContain("inviteToken")
	})
})

describe("saved signature contracts", () => {
	const png = "data:image/png;base64,aGVsbG8="
	const updatedAt = "2026-11-20T02:00:00.000Z"

	it("accepts drawn, uploaded, and typed saved marks", () => {
		expect(
			SavedSignatureSchema.parse({
				kind: "signature",
				signatureType: "drawn",
				value: png,
				updatedAt,
			}).signatureType
		).toBe("drawn")
		expect(
			SavedSignatureSchema.parse({
				kind: "signature",
				signatureType: "uploaded",
				value: png,
				updatedAt,
			}).signatureType
		).toBe("uploaded")
		expect(
			SavedSignatureSchema.parse({
				kind: "initials",
				signatureType: "typed",
				value: "Elena Reyes",
				updatedAt,
			}).value
		).toBe("Elena Reyes")
	})

	it("saves one kind at a time and rejects an empty value", () => {
		expect(
			SaveSavedSignatureSchema.parse({
				kind: "signature",
				signatureType: "typed",
				value: "Elena Reyes",
			})
		).toEqual({ kind: "signature", signatureType: "typed", value: "Elena Reyes" })
		expect(
			SaveSavedSignatureSchema.safeParse({
				kind: "signature",
				signatureType: "uploaded",
				value: "",
			}).success
		).toBe(false)
		expect(
			SaveSavedSignatureSchema.safeParse({
				kind: "signature",
				signatureType: "default",
				value: png,
			}).success
		).toBe(false)
	})

	it("returns both marks, each nullable, and can delete one or both", () => {
		expect(SavedSignaturesSchema.parse({ signature: null, initials: null })).toEqual({
			signature: null,
			initials: null,
		})
		expect(DeleteSavedSignatureSchema.parse({}).kind).toBeUndefined()
		expect(DeleteSavedSignatureSchema.parse({ kind: "signature" }).kind).toBe("signature")
		expect(DeleteSavedSignatureResultSchema.parse({ deleted: 1 }).deleted).toBe(1)
		expect(qsignSigningContract.getSavedSignatures).toBeDefined()
		expect(qsignSigningContract.saveSavedSignature).toBeDefined()
		expect(qsignSigningContract.deleteSavedSignature).toBeDefined()
	})
})
