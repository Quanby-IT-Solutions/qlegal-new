import { PgDialect } from "drizzle-orm/pg-core"

import { assertEnpCanNotarize, ENP_CANNOT_NOTARIZE_MESSAGE } from "./assert-enp-can-notarize"

const state: { rows: Array<{ kind: string }>; selectedFields: Record<string, unknown> | null } = {
	rows: [],
	selectedFields: null,
}

function chain(result: () => unknown) {
	const node: Record<string, unknown> = {}
	for (const key of ["from", "where", "limit"]) node[key] = jest.fn(() => node)
	node.then = (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
		Promise.resolve().then(result).then(resolve, reject)
	return node
}

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn((fields: Record<string, unknown>) => {
			state.selectedFields = fields
			return chain(() => state.rows)
		}),
	},
}))

beforeEach(() => {
	state.rows = []
	state.selectedFields = null
})

describe("assertEnpCanNotarize", () => {
	it("lets a commissioned ENP be booked for notarization", async () => {
		state.rows = [{ kind: "enp" }]
		await expect(assertEnpCanNotarize("enp-1")).resolves.toBeUndefined()
	})

	it("rejects a lawyer: the course certificate does not make them an ENP", async () => {
		state.rows = [{ kind: "lawyer" }]
		await expect(assertEnpCanNotarize("lawyer-1")).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: ENP_CANNOT_NOTARIZE_MESSAGE,
		})
	})

	it("rejects any non-ENP kind and an id with no profile at all", async () => {
		state.rows = [{ kind: "something-else" }]
		await expect(assertEnpCanNotarize("x")).rejects.toMatchObject({ code: "BAD_REQUEST" })
		state.rows = []
		await expect(assertEnpCanNotarize("missing")).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: ENP_CANNOT_NOTARIZE_MESSAGE,
		})
	})

	it("decides ENP-or-lawyer with the directory's own rule, not the course certificate", async () => {
		state.rows = [{ kind: "enp" }]
		await assertEnpCanNotarize("enp-1")
		const kind = state.selectedFields?.kind as never
		const { sql: rendered } = new PgDialect().sqlToQuery(kind)
		expect(rendered).toContain("commission_certificate_status")
		expect(rendered).toContain("npn_commission_no")
		expect(rendered).toContain("commission_valid_until")
		expect(rendered).toContain("sc_commission_status")
		expect(rendered).not.toContain("certificate_status\" = 'certified'")
	})
})
