import { VerifyService } from "./verify.service"

const dbSelect = jest.fn()

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: (...args: unknown[]) => dbSelect(...args),
	},
}))

jest.mock("@/config/env.config", () => ({
	env: {},
}))

beforeEach(() => {
	dbSelect.mockReset()
})

describe("VerifyService.verifyDocument local ledger only", () => {
	it("returns the local ledger hit", async () => {
		const service = new VerifyService()
		const act = {
			id: "act-local",
			actNumber: "16-010-11-2026",
			title: "Deed of Absolute Sale",
			description: "qlegal-dc:proj-local|qlegal-file:file-1|qlegal-dc-code:VAULT-99",
			enpUserId: "enp-1",
			executedAt: new Date("2026-11-10T08:00:00.000Z"),
		}
		jest
			.spyOn(
				service as unknown as {
					findActByDocumentCode: (code: string) => Promise<typeof act | null>
				},
				"findActByDocumentCode"
			)
			.mockResolvedValue(act)
		jest
			.spyOn(
				service as unknown as { loadEnpDisplayName: (id: string) => Promise<string | null> },
				"loadEnpDisplayName"
			)
			.mockResolvedValue("Atty. Local Ledger")
		dbSelect.mockReturnValue({
			from: () => ({
				where: () => ({
					limit: async () => [
						{ title: "Deed of Absolute Sale", notarizedFileObjectId: "file-archived" },
					],
				}),
			}),
		})

		const result = await service.verifyDocument({ code: "VAULT-99" })

		expect(result.isValid).toBe(true)
		expect(result.documentCode).toBe("VAULT-99")
		expect(result.actNumber).toBe("16-010-11-2026")
		expect(result.enpName).toBe("Atty. Local Ledger")
		expect(result.message).toContain("local sealed document ledger")
		expect(result.hasCertificateOfCompletion).toBe(false)
	})

	it("returns not_found when the code is not on file", async () => {
		const service = new VerifyService()
		jest
			.spyOn(
				service as unknown as { findActByDocumentCode: (code: string) => Promise<null> },
				"findActByDocumentCode"
			)
			.mockResolvedValue(null)
		jest
			.spyOn(
				service as unknown as {
					loadRegistryContext: (input: unknown) => Promise<{
						actId: null
						actNumber: null
						title: null
						enpName: null
						executedAt: null
						enpEmail: null
						doconchainProjectUuid: null
					}>
				},
				"loadRegistryContext"
			)
			.mockResolvedValue({
				actId: null,
				actNumber: null,
				title: null,
				enpName: null,
				executedAt: null,
				enpEmail: null,
				doconchainProjectUuid: null,
			})

		const result = await service.verifyDocument({ code: "MISSING-CODE" })

		expect(result.isValid).toBe(false)
		expect(result.verificationStatus).toBe("not_found")
		expect(result.documentCode).toBe("MISSING-CODE")
	})
})
