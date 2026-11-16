import { users } from "@repo/db/schema"

import { AppointmentsService } from "./appointments.service"

/** An address that must never reach an anonymous caller. */
const SENTINEL_EMAIL = "sentinel.leak.check@example.invalid"

const state: { selectedFields: Record<string, unknown> | null } = { selectedFields: null }

// The row the database "returns" deliberately carries the email under several spellings, so the
// test still fails if the service ever starts copying row fields through unfiltered.
const directoryRow = {
	userId: "enp-1",
	firstName: "Ana",
	lastName: "Santos",
	email: SENTINEL_EMAIL,
	userEmail: SENTINEL_EMAIL,
	image: "https://cdn.example.test/ana.png",
	cityProvince: "Makati, Metro Manila",
	specializations: ["civil_documents"],
	legalSpecializations: [],
	bionote: "Notary since 2015",
	paymentCancellationPolicy: null,
	baseFee: 250,
	modes: ["remote"],
	subOrgId: "org-1",
	lastSeenAt: null,
	kind: "enp",
}

function chain(result: () => unknown) {
	const node: Record<string, unknown> = {}
	for (const key of ["from", "innerJoin", "leftJoin", "where", "limit", "orderBy"]) {
		node[key] = jest.fn(() => node)
	}
	node.then = (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
		Promise.resolve().then(result).then(resolve, reject)
	return node
}

jest.mock("@/config/env.config", () => {
	const exports = { __esModule: true, env: new Proxy({}, { get: () => undefined }) }
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn((fields: Record<string, unknown>) => {
			state.selectedFields = fields
			return chain(() => [directoryRow])
		}),
	},
}))

function service() {
	const deps = Array.from({ length: AppointmentsService.length }, () => ({})) as unknown[]
	// enpPresence is the second-to-last constructor dependency.
	deps[deps.length - 2] = { liveWorkspaceByUser: jest.fn(async () => new Map()) }
	return new AppointmentsService(...(deps as ConstructorParameters<typeof AppointmentsService>))
}

beforeEach(() => {
	state.selectedFields = null
})

describe("searchDirectory never exposes an ENP email", () => {
	it("returns no email key or value to an anonymous caller", async () => {
		const result = await service().searchDirectory({} as never, null)

		expect(result).toHaveLength(1)
		expect(result[0]).toMatchObject({ id: "enp-1", firstName: "Ana", lastName: "Santos" })
		expect(JSON.stringify(result)).not.toContain(SENTINEL_EMAIL)
		expect(JSON.stringify(result).toLowerCase()).not.toContain("email")
		for (const entry of result) expect(Object.keys(entry)).not.toContain("email")
	})

	it("never selects the users.email column in the first place", async () => {
		await service().searchDirectory({} as never, null)

		const selected = state.selectedFields ?? {}
		expect(Object.keys(selected)).not.toContain("email")
		expect(Object.values(selected)).not.toContain(users.email)
	})
})
