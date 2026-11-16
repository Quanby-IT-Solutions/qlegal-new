import { ORPCError } from "@orpc/server"

import { promoteUserToEnp } from "./promote-user-to-enp"

type Row = Record<string, unknown>

const state: {
	users: Row[]
	clients: Row[]
	enps: Row[]
	updates: Row[]
	inserts: Array<{ table: string; values: Row }>
} = { users: [], clients: [], enps: [], updates: [], inserts: [] }

function selectChain(rows: () => Row[]) {
	const node: Record<string, unknown> = {}
	for (const key of ["from", "where", "limit"]) node[key] = jest.fn(() => node)
	node.then = (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
		Promise.resolve().then(rows).then(resolve, reject)
	return node
}

jest.mock("@repo/db/schema", () => ({
	users: { __t: "users" },
	clientProfiles: { __t: "clientProfiles" },
	enpProfiles: { __t: "enpProfiles" },
	subOrgs: { __t: "subOrgs" },
}))
jest.mock("drizzle-orm", () => ({ eq: jest.fn() }))

jest.mock("@/common/database/database.client", () => {
	const rowsFor = (table: { __t: string }) =>
		table.__t === "users"
			? state.users
			: table.__t === "clientProfiles"
				? state.clients
				: state.enps
	let current: { __t: string } = { __t: "users" }
	const tx = {
		insert: (table: { __t: string }) => ({
			values: (values: Row) => {
				state.inserts.push({ table: table.__t, values })
				return { returning: async () => [{ id: "sub-1" }] }
			},
		}),
	}
	return {
		db: {
			select: jest.fn(() => ({
				from: (table: { __t: string }) => {
					current = table
					return selectChain(() => rowsFor(current))
				},
			})),
			update: jest.fn(() => ({
				set: (values: Row) => {
					state.updates.push(values)
					return { where: async () => undefined }
				},
			})),
			transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback(tx),
		},
	}
})

beforeEach(() => {
	state.users = [{ id: "user-1", name: "Ana Cruz", platformRole: "none", deletedAt: null }]
	state.clients = []
	state.enps = []
	state.updates = []
	state.inserts = []
})

const COMMISSION_CERTIFICATE_KEYS = [
	"commissionCertificateStatus",
	"commissionCertificateRejectionReason",
	"commissionCertificateReviewedAt",
	"commissionCertificateReviewedByUserId",
	"commissionCertificateFileObjectId",
]

describe("promoteUserToEnp", () => {
	it("creates a certified profile and never touches the commission certificate", async () => {
		await expect(promoteUserToEnp("user-1")).resolves.toEqual({ created: true })
		const profile = state.inserts.find(insert => insert.table === "enpProfiles")?.values
		expect(profile).toMatchObject({ certificateStatus: "certified", scCommissionStatus: "active" })
		expect(profile?.rollNo).toBeTruthy()
		expect(profile?.npnCommissionNo).toBeTruthy()
		// An ENP is an approved commission certificate, which only a Superadmin review grants.
		for (const key of COMMISSION_CERTIFICATE_KEYS) expect(profile).not.toHaveProperty(key)
	})

	it("leaves an existing profile's commission certificate as it was", async () => {
		state.enps = [
			{
				userId: "user-1",
				firstName: "Ana",
				lastName: "Cruz",
				rollNo: "R-1",
				commissionCertificateStatus: "pending",
			},
		]
		await expect(promoteUserToEnp("user-1")).resolves.toEqual({ created: false })
		expect(state.updates[0]).toMatchObject({ certificateStatus: "certified", rollNo: "R-1" })
		for (const key of COMMISSION_CERTIFICATE_KEYS) expect(state.updates[0]).not.toHaveProperty(key)
	})

	it("still refuses staff accounts and unknown users", async () => {
		state.users = [{ id: "user-1", platformRole: "admin", deletedAt: null }]
		await expect(promoteUserToEnp("user-1")).rejects.toBeInstanceOf(ORPCError)
		state.users = []
		await expect(promoteUserToEnp("user-1")).rejects.toMatchObject({ code: "NOT_FOUND" })
		expect(state.inserts).toEqual([])
	})
})
