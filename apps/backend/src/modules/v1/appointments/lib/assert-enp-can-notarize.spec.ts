import { assertEnpCanNotarize, ENP_CANNOT_NOTARIZE_MESSAGE } from "./assert-enp-can-notarize"

const state: {
	rows: Array<{ certificateStatus: string }>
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
		state.rows = [{ certificateStatus: "certified" }]
		await expect(assertEnpCanNotarize("enp-1")).resolves.toBeUndefined()
	})

	it("allows a certified ENP with no approved or unexpired commission certificate", async () => {
		// Invite-link and legacy ENPs: certified, but nothing about a commission certificate, Roll No.,
		// NPN or expiry is consulted. The query reads the certificate status and nothing else.
		state.rows = [{ certificateStatus: "certified" }]
		await expect(assertEnpCanNotarize("legacy-enp")).resolves.toBeUndefined()
		expect(Object.keys(state.selectedFields ?? {})).toEqual(["certificateStatus"])
	})

	it.each(["none", "revoked", "something-else"])(
		"rejects a profile that is not certified (%s), such as a lawyer who only finished the course",
		async certificateStatus => {
			state.rows = [{ certificateStatus }]
			await expect(assertEnpCanNotarize("lawyer-1")).rejects.toMatchObject({
				code: "BAD_REQUEST",
				message: ENP_CANNOT_NOTARIZE_MESSAGE,
			})
		}
	)

	it("rejects an id with no profile at all", async () => {
		state.rows = []
		await expect(assertEnpCanNotarize("missing")).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: ENP_CANNOT_NOTARIZE_MESSAGE,
		})
	})
})
