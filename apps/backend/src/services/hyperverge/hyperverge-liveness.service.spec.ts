import {
	extractDecisionInputsFromLinkKycResults,
	extractWorkflowFlagsFromResults,
	FACE_AUTH_MISMATCH_MESSAGE,
	formatHypervergeModuleLabel,
	isSparseFailDecision,
	makeLivenessDecision,
} from "./hyperverge-liveness.service"

jest.mock("@/config/env.config", () => ({
	env: {
		HYPERVERGE_APP_ID: "test-app-id",
		HYPERVERGE_APP_KEY: "test-app-key",
		HYPERVERGE_LIVENESS_WORKFLOW_ID: "workflow_liveness",
		HYPERVERGE_IDV_REGION: "ind",
	},
}))

describe("formatHypervergeModuleLabel", () => {
	it("maps facematch module ids to Face Match", () => {
		expect(formatHypervergeModuleLabel("module_facematch")).toBe("Face Match")
	})
})

describe("extractWorkflowFlagsFromResults", () => {
	it("formats flagsFound like the HyperVerge dashboard", () => {
		expect(
			extractWorkflowFlagsFromResults({
				flagsFound: [
					{
						module: "module_facematch",
						flags: { "115": "Face match failed with high confidence" },
					},
				],
			})
		).toEqual(["Face Match: Face match failed with high confidence"])
	})
})

describe("extractDecisionInputsFromLinkKycResults", () => {
	it("reads live face from liveness and face-match flags from results", () => {
		const inputs = extractDecisionInputsFromLinkKycResults({
			status: "success",
			result: {
				applicationStatus: "auto_declined",
				results: [
					{
						moduleId: "module_liveness",
						apiResponse: {
							result: {
								details: {
									liveFace: { value: "yes", confidence: "high" },
									qualityChecks: {
										eyesClosed: { value: "no" },
										faceOccluded: { value: "no" },
										multipleFaces: { value: "no" },
									},
								},
								summary: { action: "pass" },
							},
						},
					},
					{
						moduleId: "module_facematch",
						flag: { code: "115", message: "Face match failed with high confidence" },
						apiResponse: {
							result: {
								details: { match: { value: "no", confidence: "high" } },
								summary: {
									action: "fail",
									details: [{ code: "115", message: "Face match failed with high confidence" }],
								},
							},
						},
					},
				],
				flagsFound: [
					{
						module: "module_facematch",
						flags: { "115": "Face match failed with high confidence" },
					},
				],
			},
		})

		expect(inputs).toEqual({
			liveFaceValue: "yes",
			summaryAction: "fail",
			qualityChecks: {
				eyesClosed: { value: "no" },
				occlusion: { value: "no" },
				multipleFaces: { value: "no" },
			},
			workflowFlags: ["Face Match: Face match failed with high confidence"],
		})
	})

	it("reads face-auth mismatch from the faceauth workflow", () => {
		const inputs = extractDecisionInputsFromLinkKycResults({
			status: "success",
			result: {
				results: [
					{
						moduleId: "module_liveness",
						apiResponse: {
							result: { details: { liveFace: { value: "yes" } }, summary: { action: "pass" } },
						},
					},
					{
						moduleId: "module_faceauth",
						apiResponse: {
							result: { data: { match: "no", matchScore: 10 }, summary: { action: "fail" } },
						},
					},
				],
			},
		})
		expect(inputs).toMatchObject({
			liveFaceValue: "yes",
			summaryAction: "fail",
			faceAuthMatch: "no",
		})
	})
})

describe("makeLivenessDecision", () => {
	it("prefers workflow face-match flags over 'no live face' when live face passed", () => {
		const decision = makeLivenessDecision("yes", "fail", undefined, [
			"Face Match: Face match failed with high confidence",
		])

		expect(decision.isLive).toBe(true)
		expect(decision.isApproved).toBe(false)
		expect(decision.message).toBe("Face Match: Face match failed with high confidence")
		expect(decision.qualityIssues).toEqual(["Face Match: Face match failed with high confidence"])
	})

	it("keeps no-live-face message only when there are no workflow flags", () => {
		const decision = makeLivenessDecision("unknown", "fail")
		expect(decision.message).toBe("Liveness verification failed. No live face detected.")
		expect(isSparseFailDecision(decision)).toBe(true)
	})

	it("fails on face-auth mismatch even when liveness passed", () => {
		const decision = makeLivenessDecision("yes", "pass", undefined, [], "no")
		expect(decision.isApproved).toBe(false)
		expect(decision.summaryAction).toBe("fail")
		expect(decision.faceAuthMatch).toBe("no")
		expect(decision.message).toBe(FACE_AUTH_MISMATCH_MESSAGE)
		expect(isSparseFailDecision(decision)).toBe(false)
	})

	it("includes HyperVerge empty flags message on approve", () => {
		const decision = makeLivenessDecision("yes", "pass")
		expect(decision.isApproved).toBe(true)
		expect(decision.message).toBe("Liveness verification successful.")
		expect(decision.qualityIssues).toEqual([
			"Nothing suspicious was detected. Hence, no flags were found.",
		])
	})
})
