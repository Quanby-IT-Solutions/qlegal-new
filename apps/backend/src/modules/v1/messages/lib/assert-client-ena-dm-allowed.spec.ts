import { db } from "@/common/database/database.client"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options: { message?: string } = {}
		) {
			super(options.message)
		}
	},
}))

jest.mock("drizzle-orm", () => ({
	and: jest.fn((...conditions: unknown[]) => ({ op: "and", conditions })),
	eq: jest.fn((left: unknown, right: unknown) => ({ op: "eq", left, right })),
	isNull: jest.fn((value: unknown) => ({ op: "isNull", value })),
}))

jest.mock("@repo/db/schema", () => {
	const table = (name: string) =>
		new Proxy(
			{},
			{
				get: (_target, property) => `${name}.${String(property)}`,
			}
		)
	return {
		appointments: table("appointments"),
		clientProfiles: table("clientProfiles"),
		documentReviewRequests: table("documentReviewRequests"),
		enbAccessRequests: table("enbAccessRequests"),
		enpProfiles: table("enpProfiles"),
		ienNotarialAttestations: table("ienNotarialAttestations"),
		quicksignProjects: table("quicksignProjects"),
		secretaryEnpAssignments: table("secretaryEnpAssignments"),
		users: table("users"),
	}
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

const mockDb = db as unknown as { select: jest.Mock }
const { assertClientEnaDmAllowed } =
	require("./assert-client-ena-dm-allowed") as typeof import("./assert-client-ena-dm-allowed")

describe("assertClientEnaDmAllowed secretary scope", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("allows a secretary to message a client connected through an active assigned appointment", async () => {
		mockResolveKind("secretary")
		mockResolveKind("client")
		mockQueryRows([{ id: "appointment-1" }])

		await expect(assertClientEnaDmAllowed("secretary-1", "client-1")).resolves.toBeUndefined()
		expect(mockDb.select).toHaveBeenCalledTimes(3)
	})

	it("denies a secretary messaging an unrelated client", async () => {
		mockResolveKind("secretary")
		mockResolveKind("client")
		mockQueryRows([])
		mockQueryRows([])
		mockQueryRows([])
		mockQueryRows([])

		await expect(assertClientEnaDmAllowed("secretary-1", "client-2")).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
		expect(mockDb.select).toHaveBeenCalledTimes(6)
	})

	it("denies a secretary when the assignment-derived records are no longer active", async () => {
		mockResolveKind("client")
		mockResolveKind("secretary")
		mockQueryRows([])
		mockQueryRows([])
		mockQueryRows([])
		mockQueryRows([])

		await expect(assertClientEnaDmAllowed("client-1", "secretary-1")).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
	})

	it("denies secretary conversations with non-client peers", async () => {
		mockResolveKind("secretary")
		mockResolveKind("enp")

		await expect(assertClientEnaDmAllowed("secretary-1", "enp-1")).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
		expect(mockDb.select).toHaveBeenCalledTimes(2)
	})

	it("keeps existing ENP and client messaging behavior unchanged", async () => {
		mockResolveKind("enp")
		mockResolveKind("client")

		await expect(assertClientEnaDmAllowed("enp-1", "client-1")).resolves.toBeUndefined()
		expect(mockDb.select).toHaveBeenCalledTimes(2)
	})
})

function mockResolveKind(kind: "client" | "enp" | "secretary" | "ena" | "tech" | "other") {
	const row =
		kind === "client"
			? { platformRole: null, hasClientProfile: "client-profile", hasEnpProfile: null }
			: kind === "enp"
				? { platformRole: null, hasClientProfile: null, hasEnpProfile: "enp-profile" }
				: kind === "secretary"
					? { platformRole: "secretary", hasClientProfile: null, hasEnpProfile: null }
					: kind === "ena"
						? { platformRole: "admin", hasClientProfile: null, hasEnpProfile: null }
						: kind === "tech"
							? { platformRole: "super_admin", hasClientProfile: null, hasEnpProfile: null }
							: null
	mockQueryRows(row ? [row] : [])
}

function mockQueryRows(rows: unknown[]) {
	const query: {
		from: jest.Mock
		leftJoin: jest.Mock
		innerJoin: jest.Mock
		where: jest.Mock
		limit: jest.Mock
	} = {
		from: jest.fn(),
		leftJoin: jest.fn(),
		innerJoin: jest.fn(),
		where: jest.fn(),
		limit: jest.fn(async () => rows),
	}
	query.from.mockReturnValue(query)
	query.leftJoin.mockReturnValue(query)
	query.innerJoin.mockReturnValue(query)
	query.where.mockReturnValue(query)
	mockDb.select.mockReturnValueOnce(query)
	return query
}
