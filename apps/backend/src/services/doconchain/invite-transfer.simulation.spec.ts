/**
 * Simulation: sub-org admin invite → transfer an ENP from the parent org into a newly created
 * sub-org, against a fake DocOnChain that behaves like production:
 * - parent members are paginated (10 per page, no email filter),
 * - POST sub-org members rejects anyone already in the parent ("already exist in another organization"),
 * - PUT /organization/members/{memberId}/move transfers the member,
 * - 10 requests per window, then 429 E_TOO_MANY_REQUESTS.
 */
import { Logger } from "@nestjs/common"

import {
	DoconchainAdapterService,
	type DoconchainSubOrganization,
} from "./doconchain-adapter.service"
import { DoconchainRateLimitedError } from "./lib/doconchain-rate-limited-error"
import { DoconchainEmailInForeignOrganizationError } from "./lib/is-doconchain-existing-org-email-error"
import {
	resolveDoconchainApiCredentialsForEmail,
	resolveDoconchainApiCredentialsForSubOrganization,
} from "./lib/resolve-doconchain-api-credentials"

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_API_URL: "https://api2.doconchain.test",
		DOCONCHAIN_CLIENT_KEY: "parent-key",
		DOCONCHAIN_CLIENT_SECRET: "parent-secret",
		DOCONCHAIN_ORGANIZATION_ID: "1",
		DOCONCHAIN_FORCE_GENERATED_TOKEN: "false",
		DOCONCHAIN_LOG_SENSITIVE: "false",
		NODE_ENV: "test",
	},
	doconchainDevMockOnFailure: () => false,
	doconchainOrgEmailFallback: () => "owner@quanby.test",
}))
jest.mock("./lib/resolve-doconchain-api-credentials", () => ({
	resolveDoconchainApiCredentialsForEmail: jest.fn(),
	resolveDoconchainApiCredentialsForSubOrganization: jest.fn(),
}))
jest.mock("./lib/doconchain-api-token-store", () => ({
	loadPersistedDoconchainApiToken: jest.fn().mockResolvedValue(null),
	persistDoconchainApiToken: jest.fn().mockResolvedValue(undefined),
	invalidatePersistedDoconchainApiTokensForEmail: jest.fn().mockResolvedValue(undefined),
	doconchainApiTokenCacheKey: jest.fn(),
	doconchainApiTokenClientKeyFingerprint: jest.fn(),
}))

const SUB_ORG: DoconchainSubOrganization = {
	id: "26",
	uuid: "sub-org-uuid-0001",
	name: "Organization testing",
	address: null,
	type: null,
	status: "active",
	photoUrl: null,
	totalCredits: null,
	remainingCredits: null,
	createdAt: null,
	updatedAt: null,
	clientId: null,
	clientKey: null,
	clientSecret: null,
}
const ENP = "enptestaccount2@yopmail.com"

function createFakeDoconchain(opts: {
	enpInParent: boolean
	requestsAlreadyUsed?: number
	/** Real DocOnChain filters by `keyword`; `false` simulates an environment that ignores it. */
	keywordSupported?: boolean
}) {
	const PAGE_SIZE = 10
	const parent = Array.from({ length: 15 }, (_, i) => ({
		id: String(101 + i),
		name: `Member ${i}`,
		email: `member${i}@yopmail.com`,
		user_type: "ENTERPRISE_API",
	}))
	if (opts.enpInParent) parent[12] = { ...parent[12]!, name: "Test EnpOrg", email: ENP } // page 2
	const sub: typeof parent = []
	const calls: string[] = []
	let used = opts.requestsAlreadyUsed ?? 0

	const json = (body: unknown, status = 200) =>
		new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })

	const fetchImpl = async (input: string | URL, init?: RequestInit): Promise<Response> => {
		const url = new URL(String(input))
		const method = init?.method ?? "GET"
		const query = ["keyword", "page"]
			.filter(k => url.searchParams.get(k))
			.map(k => `${k}=${url.searchParams.get(k)}`)
			.join("&")
		const label = `${method} ${url.pathname}${query ? `?${query}` : ""}`
		if (++used > 10) {
			calls.push(`${label} → 429`)
			return json({ errors: [{ message: "E_TOO_MANY_REQUESTS: Too many requests" }] }, 429)
		}

		if (method === "POST" && url.pathname === "/api/v2/generate/token") {
			calls.push(`${label} → 200`)
			return json({ data: { token: `tok_${calls.length}` } })
		}
		if (method === "GET" && url.pathname === "/api/v2/organization/members") {
			const page = Number(url.searchParams.get("page") ?? "1")
			const keyword = url.searchParams.get("keyword")?.toLowerCase()
			const source =
				keyword && opts.keywordSupported !== false
					? parent.filter(m => m.email.toLowerCase().includes(keyword))
					: parent
			const rows = source.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
			calls.push(`${label} → 200 (${rows.length} rows)`)
			return json({ data: rows })
		}
		if (method === "GET" && url.pathname === `/api/v2/sub-organizations/${SUB_ORG.uuid}/members`) {
			calls.push(`${label} → 200 (${sub.length} rows)`)
			return json({ data: sub })
		}
		const move = /^\/api\/v2\/organization\/members\/(\w+)\/move$/.exec(url.pathname)
		if (method === "PUT" && move) {
			const idx = parent.findIndex(m => m.id === move[1])
			if (idx < 0) {
				calls.push(`${label} → 404`)
				return json({ message: "Member not found" }, 404)
			}
			const [member] = parent.splice(idx, 1)
			sub.push(member!)
			calls.push(`${label} → 200 (moved ${member!.email} → org 26)`)
			return json({ id: member!.id, organization_id: 26, role: "Member", email: member!.email })
		}
		if (method === "POST" && url.pathname === `/api/v2/sub-organizations/${SUB_ORG.uuid}/members`) {
			calls.push(`${label} → 422`)
			return json(
				{ message: "Cannot add an email that already exist in your or another organization" },
				422
			)
		}
		if (method === "POST" && url.pathname === "/api/v2/organization/members/auto-join") {
			calls.push(`${label} → 409`)
			return json({ message: "User already exists in the organization." }, 409)
		}
		calls.push(`${label} → 200 (unhandled)`)
		return json({ data: [] })
	}

	return { fetchImpl, calls, subMembers: sub }
}

function report(title: string, calls: string[], outcome: string) {
	// eslint-disable-next-line no-console
	console.info(
		[`\n=== ${title}`, ...calls.map((c, i) => `  ${i + 1}. ${c}`), `  OUTCOME: ${outcome}`].join(
			"\n"
		)
	)
}

function invite(dc: DoconchainAdapterService) {
	return dc.joinMemberToDoconchainSubOrganization({
		email: ENP,
		firstName: "Test",
		lastName: "EnpOrg",
		role: "Member",
		doconchainOrganizationId: SUB_ORG.id,
		subOrganizationUuid: SUB_ORG.uuid,
	})
}

describe("SIMULATION: sub-org invite transfers a parent-org ENP", () => {
	let fetchSpy: jest.SpyInstance

	beforeAll(() => Logger.overrideLogger(false))
	beforeEach(() => {
		jest.spyOn(console, "log").mockImplementation(() => undefined)
		;(resolveDoconchainApiCredentialsForEmail as jest.Mock).mockResolvedValue({
			source: "parent",
			clientKey: "parent-key",
			clientSecret: "parent-secret",
		})
		;(resolveDoconchainApiCredentialsForSubOrganization as jest.Mock).mockResolvedValue({
			source: "sub-org",
			clientKey: "sub-key",
			clientSecret: "sub-secret",
			subOrganizationUuid: SUB_ORG.uuid,
		})
	})
	afterEach(() => {
		fetchSpy?.mockRestore()
		jest.restoreAllMocks()
	})

	function setup(opts: {
		enpInParent: boolean
		requestsAlreadyUsed?: number
		keywordSupported?: boolean
	}) {
		const fake = createFakeDoconchain(opts)
		fetchSpy = jest.spyOn(globalThis, "fetch").mockImplementation(fake.fetchImpl as typeof fetch)
		const dc = new DoconchainAdapterService()
		jest.spyOn(dc, "fetchSubOrganizations").mockResolvedValue([SUB_ORG])
		return { dc, fake }
	}

	it("E. ENP in parent org is found by keyword search and moved into the new sub-org", async () => {
		const { dc, fake } = setup({ enpInParent: true })
		let error = ""
		await invite(dc).catch(e => (error = (e as Error).message))
		const moved = fake.subMembers.some(m => m.email === ENP)
		report(
			"E. parent ENP → sub-org (keyword)",
			fake.calls,
			error ? `ERROR: ${error}` : `OK — in sub-org: ${moved}`
		)
		expect(error).toBe("")
		expect(moved).toBe(true)
		expect(fake.calls).toHaveLength(4)
	})

	it("E2. Environment ignores keyword: ENP on page 2 is still found by paging", async () => {
		const { dc, fake } = setup({ enpInParent: true, keywordSupported: false })
		let error = ""
		await invite(dc).catch(e => (error = (e as Error).message))
		const moved = fake.subMembers.some(m => m.email === ENP)
		report(
			"E2. keyword ignored → paging",
			fake.calls,
			error ? `ERROR: ${error}` : `OK — in sub-org: ${moved}`
		)
		expect(error).toBe("")
		expect(moved).toBe(true)
		expect(fake.calls.length).toBeLessThanOrEqual(10)
	})

	it("F. DocOnChain window already used up → 'busy, try again', not 'outside Quanby Legal'", async () => {
		const { dc, fake } = setup({ enpInParent: true, requestsAlreadyUsed: 9 })
		let caught: unknown
		await invite(dc).catch(e => (caught = e))
		report("F. throttled", fake.calls, `${(caught as Error)?.name}: ${(caught as Error)?.message}`)
		expect(caught).toBeInstanceOf(DoconchainRateLimitedError)
	})

	it("G. Email truly not in the parent org → still reported as outside organization", async () => {
		const { dc, fake } = setup({ enpInParent: false })
		let caught: unknown
		await invite(dc).catch(e => (caught = e))
		report(
			"G. not in parent",
			fake.calls,
			`${(caught as Error)?.name}: ${(caught as Error)?.message.slice(0, 90)}`
		)
		expect(caught).toBeInstanceOf(DoconchainEmailInForeignOrganizationError)
	})
})
