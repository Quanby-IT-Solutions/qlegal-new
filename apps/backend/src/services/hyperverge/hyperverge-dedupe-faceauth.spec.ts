import {
	extractDedupeOutcome,
	extractFaceAuthDecision,
	foreignDedupeMatches,
	resolveEnrolledUid,
} from "./hyperverge-dedupe-faceauth"

/** Shapes from the HyperVerge module docs, wrapped the way link-kyc/results nests module responses. */
function linkKycResults(moduleId: string, apiResult: Record<string, unknown>) {
	return {
		status: "success",
		result: {
			applicationStatus: "auto_approved",
			results: [{ moduleId, apiResponse: { status: "success", result: apiResult } }],
		},
	}
}

const DEDUPE_ENROLLED = {
	data: {
		isEnrolled: { value: "yes", reason: "NA" },
		matches: { count: 0, internal: [] },
		blocklist: { count: 0, internal: [] },
	},
	summary: { value: "Enrol successful", action: "Pass" },
}

const DEDUPE_MATCH = {
	data: {
		isEnrolled: { value: "no", reason: "Face match found" },
		matches: {
			count: 1,
			internal: [
				{
					enrolDate: "11-04-2021",
					transactionId: "other-account-txn",
					matchScore: { selfie: "97.4" },
					selfie: { url: "https://orion.example/x.png", match: "yes" },
					category: "sameFace",
				},
			],
		},
		blocklist: { count: 0, internal: [] },
	},
	summary: { value: "Match found", action: "Manual Review" },
}

describe("extractDedupeOutcome", () => {
	it("returns null when the workflow has no dedupe module", () => {
		expect(
			extractDedupeOutcome(
				linkKycResults("module_liveness", {
					details: { liveFace: { value: "yes" } },
					summary: { action: "pass" },
				})
			)
		).toBeNull()
	})

	it("reads a successful enrolment", () => {
		expect(extractDedupeOutcome(linkKycResults("module_dedupe", DEDUPE_ENROLLED))).toEqual({
			enrolled: true,
			action: "pass",
			matchedUids: [],
			blocklisted: false,
			reason: null,
			unidentifiedMatchCount: 0,
		})
	})

	it("reads a same-face match that needs manual review", () => {
		expect(extractDedupeOutcome(linkKycResults("module_dedupe", DEDUPE_MATCH))).toEqual({
			enrolled: false,
			action: "manual_review",
			matchedUids: ["other-account-txn"],
			blocklisted: false,
			reason: "Face match found",
			unidentifiedMatchCount: 0,
		})
	})

	it("prefers module data over the userDetails summary on Link KYC payloads", () => {
		const payload = linkKycResults("module_dedupe", DEDUPE_MATCH)
		;(payload.result as Record<string, unknown>).userDetails = {
			dedupeMatchCount: 5,
			dedupeBlockCount: 0,
		}
		expect(extractDedupeOutcome(payload)).toMatchObject({
			matchedUids: ["other-account-txn"],
			unidentifiedMatchCount: 0,
		})
	})

	it("falls back to /v1/output dedupe counts", () => {
		const output = (userDetails: Record<string, unknown>) => ({
			status: "success",
			result: { status: "manually_approved", userDetails },
		})
		expect(
			extractDedupeOutcome(
				output({
					dedupeMatchCount: 10,
					dedupeSuspiciousMatchCount: 1,
					dedupeBlockCount: 0,
					dedupeErrorCode: "",
				})
			)
		).toEqual({
			enrolled: false,
			action: "manual_review",
			matchedUids: [],
			blocklisted: false,
			reason: null,
			unidentifiedMatchCount: 11,
		})
		expect(
			extractDedupeOutcome(output({ dedupeMatchCount: "0", dedupeBlockCount: "2" }))
		).toMatchObject({ blocklisted: true, action: "fail", unidentifiedMatchCount: 0 })
		expect(
			extractDedupeOutcome(output({ dedupeMatchCount: 0, dedupeBlockCount: 0 }))
		).toMatchObject({ action: "pass", unidentifiedMatchCount: 0, blocklisted: false })
	})

	it("treats a dedupe error code or missing counts as unknown", () => {
		expect(
			extractDedupeOutcome({
				result: { userDetails: { dedupeMatchCount: 0, dedupeErrorCode: "DEDUPE_TIMEOUT" } },
			})
		).toBeNull()
		expect(extractDedupeOutcome({ result: { userDetails: { name: "Jane" } } })).toBeNull()
	})

	it("flags blocklist hits", () => {
		const outcome = extractDedupeOutcome({
			result: {
				details: [
					{
						...DEDUPE_ENROLLED,
						data: {
							...DEDUPE_ENROLLED.data,
							isEnrolled: { value: "no", reason: "NA" },
							blocklist: { count: 1, internal: [{ transactionId: "blocked-txn" }] },
						},
						summary: { action: "Manual Review" },
					},
				],
			},
		})
		expect(outcome).toMatchObject({
			enrolled: false,
			blocklisted: true,
			matchedUids: ["blocked-txn"],
			action: "manual_review",
		})
	})
})

describe("resolveEnrolledUid / foreignDedupeMatches", () => {
	it("uses the new transaction when HyperVerge enrolled it", () => {
		const outcome = extractDedupeOutcome(linkKycResults("module_dedupe", DEDUPE_ENROLLED))!
		expect(resolveEnrolledUid({ outcome, hvTransactionId: "new-txn", ownUids: new Set() })).toBe(
			"new-txn"
		)
	})

	it("keeps the user's own earlier enrolment on re-KYC", () => {
		const outcome = {
			enrolled: false,
			action: "manual_review" as const,
			matchedUids: ["own-old-txn"],
			blocklisted: false,
			reason: null,
			unidentifiedMatchCount: 0,
		}
		const ownUids = new Set(["own-old-txn"])
		expect(resolveEnrolledUid({ outcome, hvTransactionId: "new-txn", ownUids })).toBe("own-old-txn")
		expect(foreignDedupeMatches(outcome, ownUids)).toEqual([])
	})

	it("reports matches from other accounts", () => {
		const outcome = extractDedupeOutcome(linkKycResults("module_dedupe", DEDUPE_MATCH))!
		expect(foreignDedupeMatches(outcome, new Set(["mine"]))).toEqual(["other-account-txn"])
		expect(resolveEnrolledUid({ outcome, hvTransactionId: "new-txn", ownUids: new Set() })).toBe(
			null
		)
	})
})

describe("extractFaceAuthDecision", () => {
	it("returns null for plain liveness workflows", () => {
		expect(
			extractFaceAuthDecision(
				linkKycResults("module_liveness", {
					details: { liveFace: { value: "yes" } },
					summary: { action: "pass" },
				})
			)
		).toBeNull()
	})

	it("reads a matching face-auth result", () => {
		expect(
			extractFaceAuthDecision(
				linkKycResults("module_faceauth", {
					data: { matchScore: 99, match: "yes" },
					summary: { action: "pass", details: [] },
				})
			)
		).toEqual({ match: "yes", matchScore: 99, action: "pass" })
	})

	it("reads a mismatch", () => {
		expect(
			extractFaceAuthDecision(
				linkKycResults("module_face_authentication", {
					data: { matchScore: "12", match: "no" },
					summary: { action: "fail" },
				})
			)
		).toEqual({ match: "no", matchScore: 12, action: "fail" })
	})

	it("ignores face-match module results", () => {
		expect(
			extractFaceAuthDecision(
				linkKycResults("module_facematch", {
					data: { matchScore: 40, match: "no" },
					summary: { action: "fail" },
				})
			)
		).toBeNull()
	})
})
