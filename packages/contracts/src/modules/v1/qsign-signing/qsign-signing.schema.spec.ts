import { describe, expect, it } from "vitest"

import { completeQsignSignatureRequestFromSignerFlow } from "./qsign-signing.assent.js"
import { qsignSigningContract } from "./qsign-signing.contract.js"
import {
	CompleteQsignSignatureRequestSchema,
	NotarySignsLastErrorDataSchema,
	NotYourTurnErrorDataSchema,
	QsignStepUpErrorDataSchema,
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
