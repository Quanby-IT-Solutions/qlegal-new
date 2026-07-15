import {
	isDoconchainProjectCompleted,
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
