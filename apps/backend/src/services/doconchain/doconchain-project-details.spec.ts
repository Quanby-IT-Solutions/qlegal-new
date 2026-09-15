import {
	isDoconchainProjectCompleted,
	isDoconchainProjectDeclined,
	isDoconchainRemoteStatusCompleted,
	isDoconchainSignerFinished,
	parseDoconchainProjectDetailsBody,
} from "./doconchain-project-details"

describe("parseDoconchainProjectDetailsBody", () => {
	it("captures signer signature URL and source from Get Specific Project", () => {
		const parsed = parseDoconchainProjectDetailsBody({
			message: "Ok",
			data: {
				status: "COMPLETED",
				completed_at: "2026-05-05T02:11:10.000+00:00",
				signers: [
					{
						email: "enterprisenisolo@mailinator.com",
						first_name: "DOCONCHAIN",
						last_name: "DEMO",
						status: "SIGNED",
						signed_at: "2026-05-05T02:11:10.000+00:00",
						sequence: 1,
						signature: "https://stg-docstorage.s3.ap-southeast-1.amazonaws.com/sig.png",
						signature_source: "Upload",
						initial: "https://stg-docstorage.s3.ap-southeast-1.amazonaws.com/init.png",
						initial_source: "Draw",
					},
				],
			},
		})

		expect(parsed).not.toBeNull()
		expect(isDoconchainProjectCompleted(parsed!)).toBe(true)
		expect(parsed!.signers).toHaveLength(1)
		expect(parsed!.signers[0]).toMatchObject({
			email: "enterprisenisolo@mailinator.com",
			status: "SIGNED",
			signatureUrl: "https://stg-docstorage.s3.ap-southeast-1.amazonaws.com/sig.png",
			signatureSource: "Upload",
		})
	})
})

describe("DocOnChain declined envelope", () => {
	it("does not treat a declined project as completed even when signers have signed_at", () => {
		const parsed = parseDoconchainProjectDetailsBody({
			data: {
				status: "DECLINED",
				signers: [
					{
						email: "principal@example.com",
						status: "SIGNED",
						signed_at: "2026-08-18T10:00:00.000Z",
					},
				],
			},
		})
		expect(parsed).not.toBeNull()
		expect(isDoconchainProjectDeclined(parsed!.projectStatus)).toBe(true)
		expect(isDoconchainProjectCompleted(parsed!)).toBe(false)
	})

	it("does not treat a project as completed when a signer declined", () => {
		const parsed = parseDoconchainProjectDetailsBody({
			data: {
				status: "IN_PROGRESS",
				signers: [
					{
						email: "principal@example.com",
						status: "DECLINED",
						signed_at: "2026-08-18T10:00:00.000Z",
					},
				],
			},
		})
		expect(parsed).not.toBeNull()
		expect(isDoconchainProjectCompleted(parsed!)).toBe(false)
	})
})

describe("isDoconchainRemoteStatusCompleted", () => {
	it("accepts webhook lowercase completed/validated and API COMPLETED", () => {
		expect(isDoconchainRemoteStatusCompleted("completed")).toBe(true)
		expect(isDoconchainRemoteStatusCompleted("COMPLETE")).toBe(true)
		expect(isDoconchainRemoteStatusCompleted("validated")).toBe(true)
		expect(isDoconchainRemoteStatusCompleted("COMPLETED")).toBe(true)
	})

	it("rejects signed-only and declined", () => {
		expect(isDoconchainRemoteStatusCompleted("signed")).toBe(false)
		expect(isDoconchainRemoteStatusCompleted("in_progress")).toBe(false)
		expect(isDoconchainRemoteStatusCompleted("declined")).toBe(false)
		expect(isDoconchainRemoteStatusCompleted(null)).toBe(false)
	})
})

describe("isDoconchainSignerFinished", () => {
	it("treats SIGNED status as finished", () => {
		expect(isDoconchainSignerFinished({ signedAt: new Date(), status: "SIGNED" })).toBe(true)
	})

	it("does not treat signed_at as finished when the signer declined", () => {
		expect(
			isDoconchainSignerFinished({
				signedAt: new Date("2026-08-18T10:00:00.000Z"),
				status: "DECLINED",
			})
		).toBe(false)
	})

	it("does not treat signed_at as finished while status is still PENDING", () => {
		expect(
			isDoconchainSignerFinished({
				signedAt: new Date("2026-08-18T10:00:00.000Z"),
				status: "PENDING",
			})
		).toBe(false)
	})

	it("does not treat signed_at as finished when status is empty", () => {
		expect(
			isDoconchainSignerFinished({
				signedAt: new Date("2026-08-18T10:00:00.000Z"),
				status: "",
			})
		).toBe(false)
	})
})
