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
	or: jest.fn((...conditions: unknown[]) => ({ op: "or", conditions })),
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
		secretarySubOrgMemberships: table("secretarySubOrgMemberships"),
		users: table("users"),
	}
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

const mockDb = db as unknown as { select: jest.Mock }
const { enpProfiles, secretarySubOrgMemberships } = require("@repo/db/schema") as {
	enpProfiles: unknown
	secretarySubOrgMemberships: unknown
}
const { assertClientEnaDmAllowed } =
	require("./assert-client-ena-dm-allowed") as typeof import("./assert-client-ena-dm-allowed")

/** Firm ENPs sit on a personal org with `firmSubOrgId`; legacy ones on the firm org itself. */
const SECRETARY_ENP_JOIN = {
	op: "or",
	conditions: [
		{ op: "eq", left: "enpProfiles.subOrgId", right: "secretarySubOrgMemberships.subOrgId" },
		{ op: "eq", left: "enpProfiles.firmSubOrgId", right: "secretarySubOrgMemberships.subOrgId" },
	],
}

describe("assertClientEnaDmAllowed secretary scope", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("allows a secretary to message a client connected through an appointment with an ENP in the secretary sub-org", async () => {
		mockResolveKind("secretary")
		mockResolveKind("client")
		const connectionQuery = mockQueryRows([{ id: "appointment-1" }])

		await expect(assertClientEnaDmAllowed("secretary-1", "client-1")).resolves.toBeUndefined()
		expect(mockDb.select).toHaveBeenCalledTimes(3)
		expect(connectionQuery.from.mock.calls[0]?.[0]).toBe(secretarySubOrgMemberships)
		expect(connectionQuery.innerJoin.mock.calls[0]?.[0]).toBe(enpProfiles)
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

	it("denies a secretary when the connected ENP belongs to another sub-org", async () => {
		mockResolveKind("client")
		mockResolveKind("secretary")
		const appointmentQuery = mockCrossSubOrgAppointmentQuery()
		mockQueryRows([])
		mockQueryRows([])
		mockQueryRows([])

		await expect(assertClientEnaDmAllowed("client-1", "secretary-1")).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
		expect(appointmentQuery.from.mock.calls[0]?.[0]).toBe(secretarySubOrgMemberships)
		expect(appointmentQuery.innerJoin.mock.calls[0]?.[0]).toBe(enpProfiles)
		expect(appointmentQuery.innerJoin.mock.calls[0]?.[1]).toEqual(SECRETARY_ENP_JOIN)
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

	it("allows sales to message clients without secretary scoping", async () => {
		mockResolveKind("sales")
		mockResolveKind("client")

		await expect(assertClientEnaDmAllowed("sales-1", "client-1")).resolves.toBeUndefined()
		expect(mockDb.select).toHaveBeenCalledTimes(2)
	})

	it.each(["client", "enp"] as const)("allows a %s to message accounting", async kind => {
		mockResolveKind(kind)
		mockResolveKind("accounting")

		await expect(assertClientEnaDmAllowed(`${kind}-1`, "accounting-1")).resolves.toBeUndefined()
		expect(mockDb.select).toHaveBeenCalledTimes(2)
	})
})

function mockResolveKind(
	kind: "client" | "enp" | "secretary" | "ena" | "tech" | "sales" | "accounting" | "other"
) {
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
							: kind === "sales"
								? { platformRole: "sales", hasClientProfile: null, hasEnpProfile: null }
								: kind === "accounting"
									? { platformRole: "accounting", hasClientProfile: null, hasEnpProfile: null }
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

function mockCrossSubOrgAppointmentQuery() {
	const query = mockQueryRows([])
	query.limit.mockImplementation(async () => {
		const [joinedTable, joinedOn] = query.innerJoin.mock.calls[0] ?? []
		const isScopedToSecretarySubOrg =
			query.from.mock.calls[0]?.[0] === secretarySubOrgMemberships &&
			joinedTable === enpProfiles &&
			JSON.stringify(joinedOn) === JSON.stringify(SECRETARY_ENP_JOIN)

		return isScopedToSecretarySubOrg ? [] : [{ id: "appointment-with-other-sub-org-enp" }]
	})
	return query
}
