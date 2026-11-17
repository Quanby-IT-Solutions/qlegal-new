import {
	affiantCompetentIdType,
	chooseAffiantProfile,
	pickAffiantIdentityTxn,
} from "./qlegal-notarial-render-adapter"

jest.mock("@/config/env.config", () => ({
	env: { NODE_ENV: "test" },
	publicAppUrl: () => "http://test.invalid",
}))

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

describe("affiant ID type, shared with the acknowledgment", () => {
	const client = { governmentIdType: "" as string | null, latestHypervergeTxnId: null }
	const enp = { governmentIdType: "phl_dl", latestHypervergeTxnId: null }

	it("does not borrow the ENP type when the client profile is present but empty", async () => {
		const profile = chooseAffiantProfile(client, enp)
		expect(profile).toBe(client)
		await expect(affiantCompetentIdType(profile, undefined, undefined)).resolves.toBeNull()
	})

	it("skips a newer liveness transaction and reads the ID transaction", async () => {
		const txns = [
			{
				id: "live-1",
				rawResponseJson: { workflowKind: "liveness", documentType: "passport" },
				ocrJson: null,
			},
			{
				id: "id-1",
				rawResponseJson: { workflowKind: "onboarding", documentType: "philsys" },
				ocrJson: { mergedFields: { idType: "philsys" } },
			},
		]
		const profile = { governmentIdType: null, latestHypervergeTxnId: "live-1" }
		const txn = pickAffiantIdentityTxn(profile, txns)
		expect(txn?.id).toBe("id-1")
		await expect(
			affiantCompetentIdType(
				profile,
				{ ...txn!, hvTransactionId: "hv-id" },
				undefined
			)
		).resolves.toBe("Philippine National ID")
	})

	it("uses the HyperVerge log ID type when the stored transaction has none", async () => {
		const kycLogs = {
			getKycLogs: jest.fn(async () => ({
				status: "success",
				result: {
					results: [
						{
							module: "id_validation",
							fieldsExtracted: { idType: "passport" },
						},
					],
				},
			})),
		}
		await expect(
			affiantCompetentIdType(
				{ governmentIdType: null },
				{
					hvTransactionId: "hv-ada",
					ocrJson: null,
					rawResponseJson: { workflowKind: "onboarding" },
				},
				kycLogs
			)
		).resolves.toBe("Philippine Passport")
		expect(kycLogs.getKycLogs).toHaveBeenCalledWith("hv-ada")
	})
})
