import type { SQL } from "drizzle-orm"
import { PgDialect } from "drizzle-orm/pg-core"

import { assertEnpCanNotarize, ENP_CANNOT_NOTARIZE_MESSAGE } from "./assert-enp-can-notarize"

const state: {
	rows: Array<{ certificateStatus: string; kind: string }>
	selectedFields: Record<string, unknown> | null
} = {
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
	it("lets a certified ENP be booked for notarization", async () => {
		state.rows = [{ certificateStatus: "certified", kind: "enp" }]
		await expect(assertEnpCanNotarize("enp-1")).resolves.toBeUndefined()
	})

	it("lets an ENP through (approved commission certificate, roll, NPN and a valid date)", async () => {
		// Same row the directory calls an ENP. Only a Superadmin-approved commission certificate
		// gets a profile here; nothing backfills it and promoting a lawyer does not set it.
		state.rows = [{ certificateStatus: "certified", kind: "enp" }]
		await expect(assertEnpCanNotarize("approved-enp")).resolves.toBeUndefined()
	})

	it("refuses a course-certified lawyer: certified is not enough", async () => {
		state.rows = [{ certificateStatus: "certified", kind: "lawyer" }]
		await expect(assertEnpCanNotarize("lawyer-1")).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: ENP_CANNOT_NOTARIZE_MESSAGE,
		})
	})

	it("refuses an ENP whose commission has expired (the directory reads them as a lawyer)", async () => {
		state.rows = [{ certificateStatus: "certified", kind: "lawyer" }]
		await expect(assertEnpCanNotarize("expired-enp")).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
	})

	it.each(["none", "revoked", "something-else"])(
		"refuses a profile that is not certified (%s), even if the directory calls it an ENP",
		async certificateStatus => {
			state.rows = [{ certificateStatus, kind: "enp" }]
			await expect(assertEnpCanNotarize("enp-2")).rejects.toMatchObject({
				code: "BAD_REQUEST",
				message: ENP_CANNOT_NOTARIZE_MESSAGE,
			})
		}
	)

	it("refuses an id with no profile at all", async () => {
		state.rows = []
		await expect(assertEnpCanNotarize("missing")).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: ENP_CANNOT_NOTARIZE_MESSAGE,
		})
	})

	it("decides ENP-or-lawyer with the directory's own predicate (buildDirectoryKindSelect)", async () => {
		state.rows = [{ certificateStatus: "certified", kind: "enp" }]
		await assertEnpCanNotarize("enp-1")
		const fields = state.selectedFields as Record<string, SQL>
		expect(Object.keys(fields).toSorted()).toEqual(["certificateStatus", "kind"])
		const { sql: rendered } = new PgDialect().sqlToQuery(fields.kind!)
		for (const column of [
			"commission_certificate_status",
			"roll_no",
			"npn_commission_no",
			"commission_valid_until",
			"sc_commission_status",
		]) {
			expect(rendered).toContain(column)
		}
	})
})
