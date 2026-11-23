import { ORPCError } from "@orpc/server"

const mockLimit = jest.fn()
const mockOrderBy = jest.fn(() => ({ limit: mockLimit }))
const mockWhere = jest.fn(() => ({ orderBy: mockOrderBy }))
const mockLeftJoin: jest.Mock = jest.fn(() => ({ leftJoin: mockLeftJoin, where: mockWhere }))
const mockFrom = jest.fn(() => ({ leftJoin: mockLeftJoin }))
const mockSelect = jest.fn(() => ({ from: mockFrom }))

jest.mock("@/common/database/database.client", () => ({
	db: { select: mockSelect },
}))

const { SignerAccountSearchService } =
	require("./signer-account-search.service") as typeof import("./signer-account-search.service")

describe("SignerAccountSearchService (QUA-762)", () => {
	const rateLimit = { check: jest.fn() }

	function service() {
		return new SignerAccountSearchService(rateLimit as never)
	}

	beforeEach(() => {
		jest.clearAllMocks()
		rateLimit.check.mockResolvedValue(undefined)
		mockLimit.mockResolvedValue([])
	})

	it("rate limits per signed-in user before touching the database", async () => {
		rateLimit.check.mockRejectedValue(
			new ORPCError("TOO_MANY_REQUESTS", { message: "Too many account searches." })
		)
		await expect(service().search("viewer-1", "ana")).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
		})
		expect(rateLimit.check).toHaveBeenCalledWith(
			"signer-account-search:viewer-1",
			expect.objectContaining({ limit: 60, windowMs: 60_000 })
		)
		expect(mockSelect).not.toHaveBeenCalled()
	})

	it("does not query for a term shorter than three characters", async () => {
		await expect(service().search("viewer-1", "%a%")).resolves.toEqual({ accounts: [] })
		expect(mockSelect).not.toHaveBeenCalled()
	})

	it("selects only email and name columns and returns structured parts", async () => {
		mockLimit.mockResolvedValue([
			{
				email: "ana@example.com",
				canonicalFirstName: "Ana",
				canonicalMiddleName: "",
				canonicalLastName: "Reyes",
				canonicalSuffix: null,
				clientFirstName: "Ana",
				clientMiddleName: "",
				clientLastName: "Reyes",
				enpFirstName: null,
				enpMiddleName: null,
				enpLastName: null,
				enpSuffix: null,
			},
		])

		const result = await service().search("viewer-1", "ana")

		expect(result).toEqual({
			accounts: [{ email: "ana@example.com", firstName: "Ana", lastName: "Reyes" }],
		})
		const projection = (mockSelect.mock.calls[0] as unknown[])[0] as Record<string, unknown>
		expect(Object.keys(projection).sort()).toEqual(
			[
				"email",
				"canonicalFirstName",
				"canonicalMiddleName",
				"canonicalLastName",
				"canonicalSuffix",
				"clientFirstName",
				"clientMiddleName",
				"clientLastName",
				"enpFirstName",
				"enpMiddleName",
				"enpLastName",
				"enpSuffix",
			].sort()
		)
		expect(mockLimit).toHaveBeenCalledWith(16)
	})
})
