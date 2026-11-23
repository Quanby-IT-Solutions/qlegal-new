import { PgDialect } from "drizzle-orm/pg-core"

import {
	PUBLIC_PROFILE_NOT_FOUND_MESSAGE,
	PublicProfileOnlineSchema,
	PublicProfileSchema,
} from "@repo/contracts"

import {
	buildDirectoryFirmScopeClause,
	resolveDirectoryFirmAudience,
} from "../appointments/lib/directory-search-filters"
import { publicProfilePhotoUrl, PublicProfileService } from "./public-profile.service"

/** Values that must never reach an anonymous caller, under several spellings. */
const SENTINEL_EMAIL = "sentinel.leak.check@example.invalid"
const SENTINEL_PHONE = "+639171234567"
const SENTINEL_FEE = 987654
const SENTINEL_COMMISSION_NO = "NPN-SENTINEL-0042"

const state: {
	selectedFields: Record<string, unknown> | null
	whereArg: unknown
	rows: Array<Record<string, unknown>>
	selectCalls: number
} = { selectedFields: null, whereArg: null, rows: [], selectCalls: 0 }

function chain(result: () => unknown) {
	const node: Record<string, unknown> = {}
	for (const key of ["from", "innerJoin", "leftJoin", "limit", "orderBy"]) {
		node[key] = jest.fn(() => node)
	}
	node.where = jest.fn((arg: unknown) => {
		state.whereArg = arg
		return node
	})
	node.then = (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
		Promise.resolve().then(result).then(resolve, reject)
	return node
}

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn((fields: Record<string, unknown>) => {
			state.selectedFields = fields
			state.selectCalls += 1
			return chain(() => state.rows)
		}),
	},
}))

const VALID_UNTIL = new Date("2028-03-31T00:00:00.000Z")

function row(overrides: Record<string, unknown> = {}) {
	return {
		userId: "usr_8Hk2xP4qLm9Z",
		firstName: " Maria ",
		lastName: "Reyes ",
		image: "/api/v1/profile-photos/5f1c1c0e-5a56-4b8e-9f43-0f1a2b3c4d5e",
		cityProvince: "Quezon City, Metro Manila",
		bionote: "  Electronic Notary Public serving Metro Manila.  ",
		commissionValidUntil: VALID_UNTIL,
		subOrgId: "org-personal-1",
		lastSeenAt: null,
		kind: "enp",
		consultationCapable: true,
		consultationOffered: true,
		notarizationOffered: true,
		// Present on the "row" under several spellings: the service must pick fields, never spread.
		email: SENTINEL_EMAIL,
		userEmail: SENTINEL_EMAIL,
		phoneE164: SENTINEL_PHONE,
		baseFee: SENTINEL_FEE,
		directoryBaseFeePhp: SENTINEL_FEE,
		npnCommissionNo: SENTINEL_COMMISSION_NO,
		...overrides,
	}
}

function makeService(live = new Map<string, string>()) {
	const presence = { liveWorkspaceByUser: jest.fn(async () => live) }
	return { service: new PublicProfileService(presence as never), presence }
}

async function errorOf(promise: Promise<unknown>) {
	try {
		await promise
	} catch (error) {
		return error as { code: string; message: string; status?: number; data?: unknown }
	}
	throw new Error("expected a rejection")
}

beforeEach(() => {
	state.selectedFields = null
	state.whereArg = null
	state.rows = [row()]
	state.selectCalls = 0
})

describe("publicProfile.get allow-list", () => {
	it("returns exactly the allow-listed keys and never copies row fields through", async () => {
		const { service } = makeService()
		const profile = await service.get("usr_8Hk2xP4qLm9Z")

		expect(Object.keys(profile).toSorted()).toEqual([
			"bionote",
			"city",
			"commission",
			"displayName",
			"id",
			"isOnline",
			"kind",
			"offers",
			"photoUrl",
		])
		expect(profile).toEqual({
			id: "usr_8Hk2xP4qLm9Z",
			displayName: "Atty. Maria Reyes",
			kind: "enp",
			photoUrl: "/api/v1/profile-photos/5f1c1c0e-5a56-4b8e-9f43-0f1a2b3c4d5e",
			city: "Quezon City, Metro Manila",
			bionote: "Electronic Notary Public serving Metro Manila.",
			offers: { notarization: true, consultation: true },
			commission: { validUntil: "2028-03-31T00:00:00.000Z" },
			isOnline: false,
		})
		// The contract's strict schema accepts it, so nothing extra rides along.
		expect(PublicProfileSchema.safeParse(profile).success).toBe(true)
	})

	it("leak sentinel: email, phone, fee and commission number are never serialized", async () => {
		const { service } = makeService()
		const json = JSON.stringify(await service.get("usr_8Hk2xP4qLm9Z"))

		expect(json).not.toContain(SENTINEL_EMAIL)
		expect(json).not.toContain(SENTINEL_PHONE)
		expect(json).not.toContain(String(SENTINEL_FEE))
		expect(json).not.toContain(SENTINEL_COMMISSION_NO)
		expect(json.toLowerCase()).not.toContain("email")
		expect(json.toLowerCase()).not.toMatch(/phone|fee|npn|commissionno/)
	})

	it("never selects the private columns in the first place", async () => {
		await makeService().service.get("usr_8Hk2xP4qLm9Z")

		const selected = Object.keys(state.selectedFields ?? {}).toSorted()
		expect(selected).toEqual([
			"bionote",
			"cityProvince",
			"commissionValidUntil",
			"consultationCapable",
			"consultationOffered",
			"firstName",
			"image",
			"kind",
			"lastName",
			"lastSeenAt",
			"notarizationOffered",
			"subOrgId",
			"userId",
		])
		for (const forbidden of [
			"email",
			"phoneE164",
			"baseFee",
			"directoryBaseFeePhp",
			"npnCommissionNo",
			"notaryAddress",
			"homeStreet",
			"tin",
		]) {
			expect(selected).not.toContain(forbidden)
		}
	})

	it("reads the directory's eligibility predicates, not a second definition", async () => {
		await makeService().service.get("usr_8Hk2xP4qLm9Z")

		const { sql: rendered } = new PgDialect().sqlToQuery(state.whereArg as never)
		// users not deleted + the marketplace audience (personal sub-org, not deleted): firm ENPs are out.
		expect(rendered).toContain('"users"."deleted_at" is null')
		expect(rendered).toContain('"sub_orgs"."kind" = $')
		expect(rendered).toContain('"sub_orgs"."deleted_at" is null')
		expect(rendered).toContain('"enp_profiles"."user_id" = $')
	})

	it("uses the directory's own marketplace firm-scope clause, nothing stricter or looser", async () => {
		await makeService().service.get("usr_8Hk2xP4qLm9Z")
		const dialect = new PgDialect()
		const renderedWhere = dialect.sqlToQuery(state.whereArg as never).sql.replace(/\$\d+/g, "$")
		const directoryClause = dialect
			.sqlToQuery(buildDirectoryFirmScopeClause(resolveDirectoryFirmAudience(null)))
			.sql.replace(/\$\d+/g, "$")
		expect(renderedWhere).toContain(directoryClause)
		// An ENP on a personal org that records a firm membership (firm_sub_org_id) has a page:
		// only an ENP whose own sub-org is a firm is out, exactly as in the directory.
		expect(renderedWhere).not.toContain("firm_sub_org_id")
	})
})

describe("publicProfile.get offers", () => {
	it("a lawyer never offers notarization, even when their services list it", async () => {
		state.rows = [
			row({ kind: "lawyer", notarizationOffered: true, commissionValidUntil: VALID_UNTIL }),
		]
		const profile = await makeService().service.get("usr_8Hk2xP4qLm9Z")

		expect(profile.kind).toBe("lawyer")
		expect(profile.offers).toEqual({ notarization: false, consultation: true })
		expect(profile.commission).toBeNull()
	})

	it("a kind that is neither enp nor lawyer is the same not-found as a missing profile", async () => {
		const { service } = makeService()
		state.rows = []
		const unknown = await errorOf(service.get("usr_unknown"))
		state.rows = [row({ kind: null })]
		const clientBadge = await errorOf(service.get("usr_8Hk2xP4qLm9Z"))
		expect(clientBadge.code).toBe(unknown.code)
		expect(clientBadge.message).toBe(unknown.message)
	})

	it("an ENP who turned consultation off offers notarization only", async () => {
		state.rows = [row({ consultationOffered: false })]
		const profile = await makeService().service.get("usr_8Hk2xP4qLm9Z")
		expect(profile.offers).toEqual({ notarization: true, consultation: false })
	})

	it("an ENP who is not consultation-capable (course not done, not certified) offers notarization only", async () => {
		state.rows = [row({ consultationCapable: false })]
		const profile = await makeService().service.get("usr_8Hk2xP4qLm9Z")
		expect(profile.offers).toEqual({ notarization: true, consultation: false })
	})

	it("offers nothing: the same not-found as an unknown id", async () => {
		const { service } = makeService()
		const unknown = await (async () => {
			state.rows = []
			return errorOf(service.get("usr_unknown"))
		})()
		state.rows = [row({ consultationCapable: false, notarizationOffered: false })]
		const none = await errorOf(service.get("usr_8Hk2xP4qLm9Z"))
		state.rows = [row({ kind: "lawyer", consultationOffered: false })]
		const lawyerNone = await errorOf(service.get("usr_8Hk2xP4qLm9Z"))

		for (const error of [none, lawyerNone]) {
			expect(error.code).toBe(unknown.code)
			expect(error.message).toBe(unknown.message)
			expect(error.status).toBe(unknown.status)
			expect(error.data).toEqual(unknown.data)
		}
	})

	it("an SC-suspended or expired commission falls into the lawyer filter (consultation only, no commission block)", async () => {
		// The SQL decides `kind` with buildDirectoryLawyerOnlyFilter; the service must honor it.
		state.rows = [
			row({ kind: "lawyer", commissionValidUntil: new Date("2020-01-01T00:00:00.000Z") }),
		]
		const profile = await makeService().service.get("usr_8Hk2xP4qLm9Z")
		expect(profile.kind).toBe("lawyer")
		expect(profile.offers.notarization).toBe(false)
		expect(profile.commission).toBeNull()
	})
})

describe("publicProfile.get 404 parity", () => {
	it.each([
		["unknown id", "usr_unknown", []],
		["deleted account / firm ENP / not listed (the query filters them out)", "usr_gone", []],
	])("%s answers with the fixed not-found", async (_label, id, rows) => {
		state.rows = rows
		const error = await errorOf(makeService().service.get(id))
		expect(error.code).toBe("NOT_FOUND")
		expect(error.message).toBe(PUBLIC_PROFILE_NOT_FOUND_MESSAGE)
	})

	it.each([
		["empty", ""],
		["spaces", "   "],
		["slashes", "../../etc/passwd"],
		["too long", "x".repeat(129)],
		["unicode", "usr_é"],
		["query-ish", "usr?x=1"],
	])(
		"a malformed id (%s) is the same error as an unknown one and costs no query",
		async (_l, id) => {
			const { service } = makeService()
			state.rows = []
			const unknown = await errorOf(service.get("usr_unknown"))
			const callsAfterUnknown = state.selectCalls
			const malformed = await errorOf(service.get(id))

			expect(malformed.code).toBe(unknown.code)
			expect(malformed.message).toBe(unknown.message)
			expect(malformed.status).toBe(unknown.status)
			expect(malformed.data).toEqual(unknown.data)
			expect(state.selectCalls).toBe(callsAfterUnknown)
		}
	)

	it("says nothing about why a page is unavailable", async () => {
		state.rows = []
		const error = await errorOf(makeService().service.get("usr_unknown"))
		expect(error.message.toLowerCase()).not.toMatch(
			/firm|deleted|suspend|expired|hidden|banned|lawyer/
		)
	})
})

describe("publicProfile.get photo and presence", () => {
	const UUID = "5f1c1c0e-5a56-4b8e-9f43-0f1a2b3c4d5e"
	it.each([
		[`/api/v1/profile-photos/${UUID}`, `/api/v1/profile-photos/${UUID}`],
		[`  /api/v1/profile-photos/${UUID}  `, `/api/v1/profile-photos/${UUID}`],
		[
			"https://lh3.googleusercontent.com/a/ACg8oc=s96-c",
			"https://lh3.googleusercontent.com/a/ACg8oc=s96-c",
		],
		["https://LH3.GoogleUserContent.com/a/x", "https://LH3.GoogleUserContent.com/a/x"],
	])("accepts %s", (input, expected) => {
		expect(publicProfilePhotoUrl(input)).toBe(expected)
	})

	it.each([
		"/api/v1/profile-photos/abc",
		"/api/v1/profile-photos/not-a-uuid",
		`/api/v1/profile-photos/${UUID}/../../internal`,
		`/api/v1/profile-photos/${UUID}?x=1`,
		`/api/v1/profile-photos/${UUID}/extra`,
		"/api/v1/internal/metrics",
		"https://cdn.example.test/a.png",
		"https://lh3.googleusercontent.com.evil.example/a.png",
		"https://evil.example/lh3.googleusercontent.com/a.png",
		"https://user:pw@lh3.googleusercontent.com/a.png",
		"https://lh3.googleusercontent.com:8443/a.png",
		"https://lh4.googleusercontent.com/a.png",
		"https://127.0.0.1/a.png",
		"https://169.254.169.254/latest/meta-data",
		"http://lh3.googleusercontent.com/a.png",
		`java${"script"}:alert(1)`,
		"data:image/png;base64,AAAA",
		"//evil.example/x.png",
		"not a url",
		"   ",
		"",
		null,
		undefined,
	])("drops %s so the page shows initials", input => {
		expect(publicProfilePhotoUrl(input)).toBeNull()
	})

	it("serves initials (null photo) for a row whose image is an arbitrary URL", async () => {
		state.rows = [row({ image: "https://tracker.example.test/pixel.png" })]
		expect((await makeService().service.get("usr_8Hk2xP4qLm9Z")).photoUrl).toBeNull()
	})

	it("is online when a live socket is stamped on the ENP's own workspace", async () => {
		const live = new Map([["usr_8Hk2xP4qLm9Z", "org-personal-1"]])
		const profile = await makeService(live).service.get("usr_8Hk2xP4qLm9Z")
		expect(profile.isOnline).toBe(true)
	})

	it("is online when the heartbeat is fresh and not when it is stale", async () => {
		state.rows = [row({ lastSeenAt: new Date() })]
		expect((await makeService().service.get("usr_8Hk2xP4qLm9Z")).isOnline).toBe(true)
		state.rows = [row({ lastSeenAt: new Date(Date.now() - 60 * 60_000) })]
		expect((await makeService().service.get("usr_8Hk2xP4qLm9Z")).isOnline).toBe(false)
	})

	it("returns nulls for a missing photo, city and bionote", async () => {
		state.rows = [row({ image: null, cityProvince: "  ", bionote: null })]
		const profile = await makeService().service.get("usr_8Hk2xP4qLm9Z")
		expect(profile.photoUrl).toBeNull()
		expect(profile.city).toBeNull()
		expect(profile.bionote).toBeNull()
	})
})

describe("publicProfile.online", () => {
	it("returns only { isOnline }, the same value get reports", async () => {
		state.rows = [row({ lastSeenAt: new Date() })]
		const { service } = makeService()
		const online = await service.online("usr_8Hk2xP4qLm9Z")
		expect(online).toEqual({ isOnline: true })
		expect(Object.keys(online)).toEqual(["isOnline"])
		expect(PublicProfileOnlineSchema.safeParse(online).success).toBe(true)
		expect((await service.get("usr_8Hk2xP4qLm9Z")).isOnline).toBe(online.isOnline)
	})

	it("is offline for a stale heartbeat and online for a live socket", async () => {
		state.rows = [row({ lastSeenAt: new Date(Date.now() - 60 * 60_000) })]
		expect(await makeService().service.online("usr_8Hk2xP4qLm9Z")).toEqual({ isOnline: false })
		const live = new Map([["usr_8Hk2xP4qLm9Z", "org-personal-1"]])
		expect(await makeService(live).service.online("usr_8Hk2xP4qLm9Z")).toEqual({ isOnline: true })
	})

	it("runs the same eligibility query as get (same where clause, same select)", async () => {
		const { service } = makeService()
		await service.get("usr_8Hk2xP4qLm9Z")
		const getWhere = new PgDialect().sqlToQuery(state.whereArg as never)
		const getFields = Object.keys(state.selectedFields ?? {})
		state.whereArg = null
		await service.online("usr_8Hk2xP4qLm9Z")
		expect(new PgDialect().sqlToQuery(state.whereArg as never)).toEqual(getWhere)
		expect(Object.keys(state.selectedFields ?? {})).toEqual(getFields)
	})

	it.each([
		["an unknown or ineligible id (the query returns nothing)", "usr_unknown", true],
		["a malformed id", "../../etc/passwd", false],
	])("answers %s with exactly get's not-found", async (_label, id, queries) => {
		state.rows = []
		const { service } = makeService()
		const fromGet = await errorOf(service.get(id))
		const callsAfterGet = state.selectCalls
		const fromOnline = await errorOf(service.online(id))
		expect(fromOnline.code).toBe("NOT_FOUND")
		expect(fromOnline.message).toBe(PUBLIC_PROFILE_NOT_FOUND_MESSAGE)
		expect({ ...fromOnline }).toEqual({ ...fromGet })
		expect(state.selectCalls - callsAfterGet).toBe(queries ? 1 : 0)
	})

	it("an ENP that offers nothing is not found here either", async () => {
		state.rows = [row({ notarizationOffered: false, consultationOffered: false })]
		const error = await errorOf(makeService().service.online("usr_8Hk2xP4qLm9Z"))
		expect(error.code).toBe("NOT_FOUND")
		expect(error.message).toBe(PUBLIC_PROFILE_NOT_FOUND_MESSAGE)
	})
})
