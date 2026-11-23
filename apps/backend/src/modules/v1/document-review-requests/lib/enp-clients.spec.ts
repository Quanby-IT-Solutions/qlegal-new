import { db } from "@/common/database/database.client"
import { firmSubOrgIdForEnpUser } from "@/modules/v1/sub-orgs/lib/firm-scope"

jest.mock("@/modules/v1/sub-orgs/lib/firm-scope", () => ({
	firmSubOrgIdForEnpUser: jest.fn(),
}))

jest.mock("drizzle-orm", () => ({
	and: jest.fn((...conditions: unknown[]) => ({ op: "and", conditions })),
	eq: jest.fn((left: unknown, right: unknown) => ({ op: "eq", left, right })),
	ilike: jest.fn((left: unknown, right: unknown) => ({ op: "ilike", left, right })),
	inArray: jest.fn((column: unknown, values: unknown) => ({ op: "inArray", column, values })),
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
		appointments: table("appointments"),
		clientProfiles: table("clientProfiles"),
		documentReviewRequests: table("documentReviewRequests"),
		enpClientDirectory: table("enpClientDirectory"),
		enterpriseIntakeSubmissions: table("enterpriseIntakeSubmissions"),
		users: table("users"),
	}
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		selectDistinct: jest.fn(),
	},
}))

const dbMock = db as unknown as {
	select: jest.Mock
	selectDistinct: jest.Mock
}
const firmSubOrgIdForEnpUserMock = firmSubOrgIdForEnpUser as jest.MockedFunction<
	typeof firmSubOrgIdForEnpUser
>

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
	const innerJoin = jest.fn().mockReturnValue({ where })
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

function mockSelectDistinctSubquery() {
	const where = jest.fn().mockReturnValue("subquery")
	const from = jest.fn().mockReturnValue({ where })
	dbMock.selectDistinct.mockReturnValue({ from })
	return { from, where }
}

describe("enp client firm scope", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("lists only firm (and enterprise-intake) clients in firm workspace", async () => {
		firmSubOrgIdForEnpUserMock.mockResolvedValue("firm-1")
		mockSelectDistinctSubquery()
		const { where } = mockListQuery([
			{
				id: "client-firm",
				name: "Firm Client",
				email: "firm@example.com",
				firstName: "Firm",
				lastName: "Client",
			},
		])

		const clients = await listEnpClients("enp-1", { limit: 20 }, "firm")

		expect(clients).toEqual([
			{ id: "client-firm", name: "Firm Client", email: "firm@example.com" },
		])
		const nodes = flatten(where.mock.calls[0]?.[0])
		expect(nodes).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					op: "eq",
					left: "clientProfiles.firmSubOrgId",
					right: "firm-1",
				}),
				expect.objectContaining({
					op: "inArray",
					column: "clientProfiles.userId",
				}),
			])
		)
		expect(nodes.some(n => n.op === "sql")).toBe(false)
		expect(
			nodes.some(
				n =>
					n.op === "inArray" &&
					(n as { column?: string }).column === "clientProfiles.userId" &&
					String((n as { values?: unknown }).values).includes("documentReviewRequests")
			)
		).toBe(false)
	})

	it("does not allow exact-email bypass in firm workspace", async () => {
		firmSubOrgIdForEnpUserMock.mockResolvedValue("firm-1")
		mockSelectDistinctSubquery()
		const { where } = mockCanUploadQuery([])

		await expect(
			enpCanUploadForClient("enp-1", "outsider-1", "outsider@example.com", "firm")
		).resolves.toBe(false)

		const nodes = flatten(where.mock.calls[0]?.[0])
		expect(nodes.some(n => n.op === "sql")).toBe(false)
		expect(nodes).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					op: "eq",
					left: "clientProfiles.firmSubOrgId",
					right: "firm-1",
				}),
			])
		)
	})

	it("allows a firm client in firm workspace", async () => {
		firmSubOrgIdForEnpUserMock.mockResolvedValue("firm-1")
		mockSelectDistinctSubquery()
		mockCanUploadQuery([{ id: "client-firm" }])

		await expect(enpCanUploadForClient("enp-1", "client-firm", undefined, "firm")).resolves.toBe(
			true
		)
	})

	it("lists past clients for a solo ENP and allows exact email", async () => {
		firmSubOrgIdForEnpUserMock.mockResolvedValue(null)
		mockSelectDistinctSubquery()
		mockSelectDistinctSubquery()
		mockSelectDistinctSubquery()
		const { where } = mockListQuery([
			{
				id: "new-client",
				name: null,
				email: "new@example.com",
				firstName: null,
				lastName: null,
			},
		])

		const clients = await listEnpClients(
			"enp-solo",
			{
				q: "new@example.com",
				limit: 20,
			},
			"personal"
		)

		expect(clients).toEqual([{ id: "new-client", name: "new@example.com", email: "new@example.com" }])
		const nodes = flatten(where.mock.calls[0]?.[0])
		expect(nodes.some(n => n.op === "sql")).toBe(true)
		expect(nodes).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ op: "inArray", column: "clientProfiles.userId" }),
			])
		)
		expect(
			nodes.some(
				n => n.op === "eq" && (n as { left?: string }).left === "clientProfiles.firmSubOrgId"
			)
		).toBe(false)
	})

	it("allows exact-email upload for a solo ENP", async () => {
		firmSubOrgIdForEnpUserMock.mockResolvedValue(null)
		mockSelectDistinctSubquery()
		mockSelectDistinctSubquery()
		mockSelectDistinctSubquery()
		const { where } = mockCanUploadQuery([{ id: "new-client" }])

		await expect(
			enpCanUploadForClient("enp-solo", "new-client", "new@example.com", "personal")
		).resolves.toBe(true)

		const nodes = flatten(where.mock.calls[0]?.[0])
		expect(nodes.some(n => n.op === "sql")).toBe(true)
	})

	it("uses solo scope for a firm-affiliated ENP in personal workspace", async () => {
		firmSubOrgIdForEnpUserMock.mockResolvedValue("firm-1")
		mockSelectDistinctSubquery()
		mockSelectDistinctSubquery()
		mockSelectDistinctSubquery()
		const { where } = mockListQuery([
			{
				id: "public-client",
				name: "Public Client",
				email: "public@example.com",
				firstName: "Public",
				lastName: "Client",
			},
		])

		const clients = await listEnpClients(
			"enp-firm",
			{ q: "public@example.com", limit: 20 },
			"personal"
		)

		expect(clients).toEqual([
			{ id: "public-client", name: "Public Client", email: "public@example.com" },
		])
		expect(firmSubOrgIdForEnpUserMock).not.toHaveBeenCalled()
		const nodes = flatten(where.mock.calls[0]?.[0])
		expect(nodes.some(n => n.op === "sql")).toBe(true)
		expect(
			nodes.some(
				n => n.op === "eq" && (n as { left?: string }).left === "clientProfiles.firmSubOrgId"
			)
		).toBe(false)
	})

	it("allows exact-email upload for a firm-affiliated ENP in personal workspace", async () => {
		firmSubOrgIdForEnpUserMock.mockResolvedValue("firm-1")
		mockSelectDistinctSubquery()
		mockSelectDistinctSubquery()
		mockSelectDistinctSubquery()
		const { where } = mockCanUploadQuery([{ id: "public-client" }])

		await expect(
			enpCanUploadForClient("enp-firm", "public-client", "public@example.com", "personal")
		).resolves.toBe(true)

		expect(firmSubOrgIdForEnpUserMock).not.toHaveBeenCalled()
		const nodes = flatten(where.mock.calls[0]?.[0])
		expect(nodes.some(n => n.op === "sql")).toBe(true)
	})
})
