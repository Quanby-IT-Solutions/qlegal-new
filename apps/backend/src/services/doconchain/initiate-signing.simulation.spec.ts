/**
 * Simulation: QuickSign "Initiate Signing" → DocOnChain project create, against a fake
 * DocOnChain that (1) only mints tokens for org members and (2) throttles at 10 req / 60s.
 */
import { Logger } from "@nestjs/common"
import { Readable } from "node:stream"

import { fileObjects } from "@repo/db/schema"

import { resolveDoconchainNotarialTemplate } from "@/utils/doconchain-notarial-template"

import { DoconchainAdapterService } from "./doconchain-adapter.service"
import { DoconchainProjectProvisionService } from "./doconchain-project-provision.service"
import { ensureDoconchainEnpMembershipForProjectCreate } from "./lib/ensure-doconchain-enp-project-access"
import { resolveDoconchainApiCredentialsForEmail } from "./lib/resolve-doconchain-api-credentials"

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_API_URL: "https://api2.doconchain.test",
		DOCONCHAIN_CLIENT_KEY: "parent-key",
		DOCONCHAIN_CLIENT_SECRET: "parent-secret",
		DOCONCHAIN_ORGANIZATION_ID: "100",
		DOCONCHAIN_FORCE_GENERATED_TOKEN: "false",
		DOCONCHAIN_LOG_SENSITIVE: "false",
		NODE_ENV: "test",
	},
	doconchainDevMockOnFailure: () => false,
	doconchainOrgEmailFallback: () => "owner@quanby.test",
	publicAppUrlForDoconchainCommissionQr: () => "https://notario.ph",
	usesDocusignForLiveSigning: () => false,
}))

let currentEnpEmail = ""
jest.mock("@/common/database/database.client", () => {
	const builder = () => {
		let table: unknown
		const b = {
			from(t: unknown) {
				table = t
				return b
			},
			innerJoin: () => b,
			where: () => b,
			limit: () => {
				// eslint-disable-next-line @typescript-eslint/no-require-imports
				const schema = require("@repo/db/schema")
				return Promise.resolve(
					table === schema.fileObjects
						? [{ mime: "application/pdf", sizeBytes: 64 }]
						: [
								{
									firstName: "Luke",
									lastName: "Test",
									email: currentEnpEmail,
									rollNo: "12345",
									npnCommissionNo: "NPN-1",
								},
							]
				)
			},
		}
		return b
	}
	return { db: { select: () => builder() } }
})

jest.mock("@/modules/v1/files/files.service", () => ({ FilesService: class {} }))
jest.mock("@/services/docusign/docusign-esign.service", () => ({ DocusignEsignService: class {} }))
jest.mock("@/services/hyperverge/hyperverge-kyc-logs.service", () => ({
	HypervergeKycLogsService: class {},
}))
jest.mock("@/modules/v1/auth-profile/lib/assert-enp-commission-active", () => ({
	assertEnpCommissionAllowsNotarialActs: async () => ({ ok: true }),
}))
jest.mock("@/modules/v1/auth-profile/lib/assert-government-id-allows-notarial-acts", () => ({
	assertGovernmentIdAllowsNotarialActs: async () => ({ ok: true }),
}))
jest.mock("@/utils/assert-doconchain-uploadable-pdf", () => ({
	assertDoconchainUploadablePdf: () => undefined,
}))
jest.mock("@/utils/build-doconchain-document-stamp", () => ({
	buildDoconchainStampJsonFromEnpRow: () =>
		JSON.stringify({ quanby_url: "https://notario.ph/verify?commission=NPN-1&roll=12345" }),
	describeDoconchainStampQuanbyUrl: () => "https://notario.ph/verify?commission=NPN-1&roll=12345",
	toDoconchainCreateProjectStamp: (s: string) => s,
}))
jest.mock("@/utils/doconchain-notarial-template", () => ({
	resolveDoconchainNotarialTemplate: jest.fn(() => 0),
	doconchainCertificateTitle: () => null,
	doconchainCertificatePageCount: () => 2,
	doconchainCertificateTitle: (notarizationType?: string | null) =>
		notarizationType?.trim() ? notarizationType.trim().toUpperCase() : null,
	buildDoconchainNotarialCertificate: () => ({
		template: 1,
		mainText: "SUBSCRIBED AND SWORN",
	}),
}))
jest.mock("./lib/resolve-doconchain-jurat-stamp-context", () => ({
	resolveDoconchainJuratStampContext: async () => null,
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
jest.mock("./lib/ensure-doconchain-enp-project-access", () => ({
	...jest.requireActual("./lib/ensure-doconchain-enp-project-access"),
	ensureDoconchainEnpMembershipForProjectCreate: jest.fn(),
}))

/** Fake DocOnChain: membership-gated /generate/token + 10 req / 60s throttle across all routes. */
function createFakeDoconchain(opts: {
	members: string[]
	subOrgKeyValid?: boolean
	/** First dedicated certificate (template 1–3) is rejected; template 0 is accepted. */
	rejectDedicatedTemplate?: boolean
	requestLimit?: number
}) {
	const members = new Set(opts.members.map(m => m.toLowerCase()))
	const calls: string[] = []
	let windowCount = 0
	const LIMIT = opts.requestLimit ?? 10

	const field = (body: string, name: string) =>
		new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)`).exec(body)?.[1]

	const fetchImpl = async (input: string | URL, init?: RequestInit): Promise<Response> => {
		const url = new URL(String(input))
		const route = `${init?.method ?? "GET"} ${url.pathname}`
		windowCount++
		if (windowCount > LIMIT) {
			calls.push(`${route} → 429`)
			return new Response(
				JSON.stringify({ errors: [{ message: "E_TOO_MANY_REQUESTS: Too many requests" }] }),
				{ status: 429, headers: { "Retry-After": "60" } }
			)
		}

		if (route === "POST /api/v2/generate/token") {
			const body = Buffer.isBuffer(init?.body) ? init.body.toString("utf8") : String(init?.body)
			const email = (field(body, "email") ?? "").toLowerCase()
			const clientKey = field(body, "client_key")
			const keyOk = clientKey === "parent-key" || (clientKey === "sub-key" && opts.subOrgKeyValid)
			if (keyOk && members.has(email)) {
				calls.push(`${route} (${clientKey}, ${email}) → 200`)
				return new Response(JSON.stringify({ data: { token: `tok_${email}_${calls.length}` } }))
			}
			calls.push(`${route} (${clientKey}, ${email}) → 401`)
			return new Response(
				JSON.stringify({ message: "E_UNAUTHORIZED_ACCESS: Unauthorized access" }),
				{ status: 401 }
			)
		}
		if (route === "POST /api/v2/projects") {
			const body = Buffer.isBuffer(init?.body) ? init.body.toString("utf8") : String(init?.body)
			const template = field(body, "notarial_template") ?? "0"
			if (opts.rejectDedicatedTemplate && template !== "0") {
				calls.push(`${route} template=${template} → 400`)
				return new Response(
					JSON.stringify({ message: "An error has occurred while creating the project" }),
					{ status: 400 }
				)
			}
			calls.push(`${route} template=${template} → 200`)
			return new Response(JSON.stringify({ data: { uuid: `Proj${calls.length}abcdEFGH` } }))
		}
		calls.push(`${route} → 200`)
		return new Response(JSON.stringify({ data: {} }))
	}

	return { fetchImpl, calls, join: (email: string) => members.add(email.toLowerCase()) }
}

const resolveCredentialsMock = resolveDoconchainApiCredentialsForEmail as jest.Mock
const resolveTemplateMock = resolveDoconchainNotarialTemplate as jest.Mock
const ensureMembershipMock = ensureDoconchainEnpMembershipForProjectCreate as jest.Mock

function makeProvision() {
	const dc = new DoconchainAdapterService()
	const files = {
		openDownloadStreamForTenant: async () => ({
			stream: Readable.from([Buffer.from("%PDF-1.4\n%simulated\n%%EOF")]),
		}),
	}
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	return new DoconchainProjectProvisionService(dc, {} as any, files as any, {} as any)
}

function initiateSigning(provision: DoconchainProjectProvisionService) {
	return provision.createProjectUuidFromPdfFile({
		enpUserId: "enp-1",
		subOrgIds: ["sub-1"],
		fileObjectId: "file-1",
		documentName: "Affidavit of Loss",
		sessionMode: "in_person",
		stampLayout: "live",
		logContext: "quicksign.initiateSigningProject",
	})
}

function report(title: string, calls: string[], outcome: string) {
	// eslint-disable-next-line no-console
	console.info(
		[`\n=== ${title}`, ...calls.map((c, i) => `  ${i + 1}. ${c}`), `  OUTCOME: ${outcome}`].join(
			"\n"
		)
	)
}

describe("SIMULATION: Initiate Signing → DocOnChain create project", () => {
	let fetchSpy: jest.SpyInstance

	beforeAll(() => Logger.overrideLogger(false))
	beforeEach(() => {
		jest.clearAllMocks()
		jest.spyOn(console, "log").mockImplementation(() => undefined)
		resolveCredentialsMock.mockImplementation(
			async (_email: string, o?: { forceParent?: boolean }) =>
				o?.forceParent
					? { source: "parent", clientKey: "parent-key", clientSecret: "parent-secret" }
					: { source: "parent", clientKey: "parent-key", clientSecret: "parent-secret" }
		)
		ensureMembershipMock.mockImplementation(async () => undefined)
		resolveTemplateMock.mockReturnValue(0)
	})
	afterEach(() => {
		fetchSpy?.mockRestore()
		jest.restoreAllMocks()
	})

	it("A. ENP already a member of the DocOnChain org (control)", async () => {
		currentEnpEmail = "member@yopmail.com"
		const fake = createFakeDoconchain({ members: [currentEnpEmail] })
		fetchSpy = jest.spyOn(globalThis, "fetch").mockImplementation(fake.fetchImpl as typeof fetch)

		const result = await initiateSigning(makeProvision())
		report("A. member ENP", fake.calls, `created project ${result.uuid}`)
		expect(result.uuid).toBeTruthy()
	})

	it("B. ENP NOT a member (luketest02 case)", async () => {
		currentEnpEmail = "luketest02@yopmail.com"
		const fake = createFakeDoconchain({ members: [] })
		fetchSpy = jest.spyOn(globalThis, "fetch").mockImplementation(fake.fetchImpl as typeof fetch)
		ensureMembershipMock.mockImplementation(async (_dc, a: { email: string }) => fake.join(a.email))

		let error = ""
		await initiateSigning(makeProvision()).catch(e => (error = (e as Error).message))
		report(
			"B. non-member ENP",
			fake.calls,
			`${error ? "ERROR" : "OK"} — ensureMembership called ${ensureMembershipMock.mock.calls.length}x\n  toast (280 chars): Could not create DocOnChain project: ${error.slice(0, 280)}`
		)
		// Token 401s are enriched with cross-env guidance (QLegal stg-api2 vs Notario sb-api2).
		expect(error).toMatch(/E_UNAUTHORIZED_ACCESS|do not share users|DocOnChain refused a token/)
	})

	it("C. Firm-workspace ENP, sub-org key from another host, NOT a parent member", async () => {
		currentEnpEmail = "luketest02@yopmail.com"
		resolveCredentialsMock.mockImplementation(async (_e: string, o?: { forceParent?: boolean }) =>
			o?.forceParent
				? { source: "parent", clientKey: "parent-key", clientSecret: "parent-secret" }
				: {
						source: "sub-org",
						clientKey: "sub-key",
						clientSecret: "sub-secret",
						subOrganizationUuid: "s",
					}
		)
		const fake = createFakeDoconchain({ members: [], subOrgKeyValid: false })
		fetchSpy = jest.spyOn(globalThis, "fetch").mockImplementation(fake.fetchImpl as typeof fetch)

		let error = ""
		await initiateSigning(makeProvision()).catch(e => (error = (e as Error).message))
		report(
			"C. firm ENP, stale sub-org key",
			fake.calls,
			error ? `ERROR: ${error.slice(0, 160)}` : "OK"
		)
		expect(error).toMatch(/E_UNAUTHORIZED_ACCESS|do not share users|DocOnChain refused a token/)
	})

	it("E. IEN and REN, live and pre-signed, still create a project if the certificate template is rejected", async () => {
		currentEnpEmail = "member@yopmail.com"
		resolveTemplateMock.mockReturnValue(1)
		const fake = createFakeDoconchain({
			members: [currentEnpEmail],
			rejectDedicatedTemplate: true,
			requestLimit: 40,
		})
		fetchSpy = jest.spyOn(globalThis, "fetch").mockImplementation(fake.fetchImpl as typeof fetch)
		const provision = makeProvision()
		const cases = [
			{ sessionMode: "in_person" as const, stampLayout: "live" as const },
			{ sessionMode: "remote" as const, stampLayout: "live" as const },
			{ sessionMode: "in_person" as const, stampLayout: "presigned" as const },
			{ sessionMode: "remote" as const, stampLayout: "presigned" as const },
		]

		for (const session of cases) {
			const result = await provision.createProjectUuidFromPdfFile({
				enpUserId: "enp-1",
				subOrgIds: ["sub-1"],
				fileObjectId: "file-1",
				documentName: "Deed of Absolute Sale",
				sessionMode: session.sessionMode,
				stampLayout: session.stampLayout,
				logContext: "quicksign.initiateSigningProject",
			})
			expect(result.uuid).toBeTruthy()
		}

		const projectCalls = fake.calls.filter(call => call.startsWith("POST /api/v2/projects"))
		expect(projectCalls.filter(call => call.includes("→ 400"))).toHaveLength(4)
		expect(projectCalls.filter(call => call.includes("template=0 → 200"))).toHaveLength(4)
	})

	it("D. Burst: 12 member ENPs click Initiate Signing within one minute", async () => {
		const fake = createFakeDoconchain({
			members: Array.from({ length: 12 }, (_, i) => `enp${i}@yopmail.com`),
		})
		fetchSpy = jest.spyOn(globalThis, "fetch").mockImplementation(fake.fetchImpl as typeof fetch)
		const provision = makeProvision()

		const outcomes: string[] = []
		for (let i = 0; i < 12; i++) {
			currentEnpEmail = `enp${i}@yopmail.com`
			await initiateSigning(provision)
				.then(r => outcomes.push(`enp${i}: OK ${r.uuid}`))
				.catch(e => outcomes.push(`enp${i}: ERROR ${(e as Error).message.slice(0, 90)}`))
		}
		report("D. burst of 12", fake.calls, `\n    ${outcomes.join("\n    ")}`)
		expect(outcomes.length).toBe(12)
	})
})
