import { db } from "@/common/database/database.client"

jest.mock("drizzle-orm", () => ({
	and: jest.fn((...conditions: unknown[]) => ({ op: "and", conditions })),
	eq: jest.fn((left: unknown, right: unknown) => ({ op: "eq", left, right })),
	ilike: jest.fn((left: unknown, right: unknown) => ({ op: "ilike", left, right })),
	isNull: jest.fn((value: unknown) => ({ op: "isNull", value })),
	ne: jest.fn((left: unknown, right: unknown) => ({ op: "ne", left, right })),
	or: jest.fn((...conditions: unknown[]) => ({ op: "or", conditions })),
	sql: jest.fn((strings: TemplateStringsArray, ...values: unknown[]) => ({
		op: "sql",
		strings: [...strings],
		values,
	})),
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
		clientProfiles: table("clientProfiles"),
		userIdentityNames: table("userIdentityNames"),
		users: table("users"),
	}
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

const dbMock = db as unknown as {
	select: jest.Mock
}

const { listEnpClients, enpCanUploadForClient } =
	require("./enp-clients") as typeof import("./enp-clients")

type WhereArg = {
	op: string
	conditions?: WhereArg[]
	left?: unknown
	right?: unknown
	values?: unknown
	strings?: string[]
}

function flatten(node: unknown): WhereArg[] {
	if (!node || typeof node !== "object") return []
	const n = node as WhereArg
	if (n.op === "and" || n.op === "or") {
		return [n, ...(n.conditions ?? []).flatMap(flatten)]
	}
	return [n]
}

function mockListQuery(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const orderBy = jest.fn().mockReturnValue({ limit })
	const where = jest.fn().mockReturnValue({ orderBy })
	const leftJoin = jest.fn().mockReturnValue({ where })
	const innerJoin = jest.fn().mockReturnValue({ leftJoin })
	const from = jest.fn().mockReturnValue({ innerJoin })
	dbMock.select.mockReturnValueOnce({ from })
	return { where, limit }
}

function mockCanUploadQuery(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const innerJoin = jest.fn().mockReturnValue({ where })
	const from = jest.fn().mockReturnValue({ innerJoin })
	dbMock.select.mockReturnValueOnce({ from })
	return { where, limit }
}

describe("enp clients (open name/email search)", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("lists any registered client matching name or email", async () => {
		const { where } = mockListQuery([
			{
				id: "client-1",
				name: "ERIK KEN MALTO MANDANE",
				email: "erikkennmandane@gmail.com",
				firstName: "ERIK KEN",
				lastName: "MANDANE",
			},
		])

		const clients = await listEnpClients(
			"enp-1",
			{ q: "ERIK KEN MALTO MANDANE", limit: 20 },
			"personal"
		)

		expect(clients).toEqual([
			{
				id: "client-1",
				name: "ERIK KEN MANDANE",
				email: "erikkennmandane@gmail.com",
				firstName: "ERIK KEN",
				lastName: "MANDANE",
			},
		])
		const nodes = flatten(where.mock.calls[0]?.[0])
		expect(nodes).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ op: "ne", left: "clientProfiles.userId", right: "enp-1" }),
				expect.objectContaining({ op: "ilike", left: "users.name" }),
				expect.objectContaining({ op: "ilike", left: "users.email" }),
			])
		)
		expect(nodes.some(n => n.op === "inArray")).toBe(false)
		expect(
			nodes.some(
				n => n.op === "eq" && (n as { left?: string }).left === "clientProfiles.firmSubOrgId"
			)
		).toBe(false)
	})

	it("scrubs a leading-period surname from client_profiles so upload-for-client can proceed", async () => {
		mockListQuery([
			{
				id: "analyn",
				name: "Analyn Colibao Quitalig",
				email: "analyn0929@gmail.com",
				firstName: "Analyn",
				lastName: ".Quitalig",
			},
		])

		const clients = await listEnpClients("enp-1", { q: "Analyn", limit: 20 }, "personal")

		expect(clients).toEqual([
			{
				id: "analyn",
				name: "Analyn Quitalig",
				email: "analyn0929@gmail.com",
				firstName: "Analyn",
				lastName: "Quitalig",
			},
		])
	})

	it("falls back to users.name when scrubbed profile parts are still not a legal name", async () => {
		mockListQuery([
			{
				id: "client-2",
				name: "Maria Santos Cruz",
				email: "maria@example.com",
				firstName: "M",
				lastName: ".",
			},
		])

		const clients = await listEnpClients("enp-1", { q: "Maria", limit: 20 }, "personal")

		expect(clients).toEqual([
			{
				id: "client-2",
				name: "Maria Santos Cruz",
				email: "maria@example.com",
			},
		])
	})

	it("does not require firm membership in firm workspace", async () => {
		const { where } = mockListQuery([
			{
				id: "outsider",
				name: "Outsider",
				email: "out@example.com",
				firstName: "Out",
				lastName: "Sider",
			},
		])

		await listEnpClients("enp-1", { q: "out@", limit: 20 }, "firm")

		const nodes = flatten(where.mock.calls[0]?.[0])
		expect(
			nodes.some(
				n => n.op === "eq" && (n as { left?: string }).left === "clientProfiles.firmSubOrgId"
			)
		).toBe(false)
	})

	it("allows upload for any registered client", async () => {
		const { where } = mockCanUploadQuery([{ id: "client-1" }])

		await expect(
			enpCanUploadForClient("enp-1", "client-1", "erikkennmandane@gmail.com", "personal")
		).resolves.toBe(true)

		const nodes = flatten(where.mock.calls[0]?.[0])
		expect(nodes).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ op: "eq", left: "clientProfiles.userId", right: "client-1" }),
				expect.objectContaining({ op: "ne", left: "clientProfiles.userId", right: "enp-1" }),
			])
		)
		expect(nodes.some(n => n.op === "sql")).toBe(false)
		expect(nodes.some(n => n.op === "inArray")).toBe(false)
	})

	it("rejects when the client row is missing", async () => {
		mockCanUploadQuery([])
		await expect(enpCanUploadForClient("enp-1", "missing", undefined, "firm")).resolves.toBe(
			false
		)
	})
})
