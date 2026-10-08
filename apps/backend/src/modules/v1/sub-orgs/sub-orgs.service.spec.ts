import { db } from "@/common/database/database.client"

import { SubOrgsService } from "./sub-orgs.service"

jest.mock("@/common/database/database.client", () => ({
	db: {
		insert: jest.fn(),
		select: jest.fn(),
	},
}))

const dbMock = db as unknown as {
	insert: jest.Mock
	select: jest.Mock
}

function subOrgRow(overrides?: Partial<Record<string, unknown>>) {
	return {
		id: "org-1",
		platformId: "notarioph",
		ownerId: "owner-1",
		name: "Notario Workspace",
		kind: "personal",
		logoFileObjectId: null,
		primaryColor: null,
		accentColor: null,
		deletedAt: null,
		createdAt: new Date("2026-01-01T00:00:00.000Z"),
		updatedAt: new Date("2026-01-01T00:00:00.000Z"),
		...overrides,
	}
}

describe("SubOrgsService tenant isolation", () => {
	let service: SubOrgsService

	beforeEach(() => {
		jest.clearAllMocks()
		service = new SubOrgsService()
	})

	it("stamps created sub-orgs with the active platform", async () => {
		const inserted = subOrgRow()
		const returning = jest.fn().mockResolvedValue([inserted])
		const values = jest.fn().mockReturnValue({ returning })
		dbMock.insert.mockReturnValue({ values })
		const selectResponses = [[], [], [{ name: "Owner" }]]
		dbMock.select.mockImplementation(() => {
			const response = selectResponses.shift() ?? []
			const query = Promise.resolve(response)
			const limit = jest.fn().mockResolvedValue(response)
			const from = jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({
					limit,
					then: query.then.bind(query),
					catch: query.catch.bind(query),
					finally: query.finally.bind(query),
				}),
			})
			return { from }
		})

		await service.create("owner-1", { name: "Notario Workspace" }, "notarioph")

		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				ownerId: "owner-1",
				name: "Notario Workspace",
				platformId: "notarioph",
			})
		)
	})
})
