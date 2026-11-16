import { PartnerService } from "./partner.service"

const mockExisting: Array<Record<string, unknown>> = []
const mockInsert = jest.fn()
const mockExecute = jest.fn()
jest.mock("@/config/env.config", () => ({ env: {} }))
jest.mock("@/modules/v1/partner-webhooks/partner-webhooks.service", () => ({
	PartnerWebhooksService: class {},
}))
jest.mock("@/common/database/database.client", () => ({
	db: {
		transaction: (fn: (tx: unknown) => unknown) =>
			fn({
				execute: mockExecute,
				select: () => ({ from: () => ({ where: async () => mockExisting }) }),
				insert: mockInsert,
			}),
	},
}))

it.each(["connect", "registration"] as const)(
	"prevents the legacy %s issuer from replacing an active DMS credential",
	async source => {
		mockInsert.mockClear()
		mockExisting.splice(0, mockExisting.length, {
			source: "link_code",
			revokedAt: null,
			tokenHash: "existing-hash",
		})
		const service = new PartnerService({} as never)
		const issuer = service as unknown as {
			issueLinkToken: (partner: string, user: string, source: string) => Promise<unknown>
		}
		await expect(issuer.issueLinkToken("partner-1", "nph-1", source)).rejects.toThrow(
			"Disconnect the DMS account connection"
		)
		expect(mockInsert).not.toHaveBeenCalled()
		expect(mockExisting[0]!.tokenHash).toBe("existing-hash")
		expect(mockExecute).toHaveBeenCalled()
	}
)
