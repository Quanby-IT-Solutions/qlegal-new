import { clearSupremeCourtTokenCache } from "./supreme-court-client"
import {
	buildScPartyLists,
	syncNotarialActToSupremeCourt,
	type SyncNotarialActInput,
} from "./sync-notarial-act"

jest.mock("@/config/env.config", () => ({
	env: {
		SUPREME_COURT_API_URL: "https://enotary.judiciary.gov.ph/prod",
		SUPREME_COURT_AUTH_URL: "https://cognito-idp.ap-southeast-1.amazonaws.com/",
		SUPREME_COURT_CLIENT_ID: "test-client-id",
		SUPREME_COURT_USERNAME: "enfp@example.com",
		SUPREME_COURT_PASSWORD: "test-password",
		SUPREME_COURT_NFN: "NFN-2026-00078",
	},
}))

jest.mock("@/modules/v1/auth-profile/lib/enp-commission-validation", () => ({
	isScCommissionStatusBlocked: (s: string) => s === "inactive" || s === "expired",
	normalizeScCommissionStatus: (s: string) => s.trim().toLowerCase(),
}))

jest.mock("@/modules/v1/auth-profile/lib/sync-enp-sc-commission-status", () => ({
	persistEnpScCommissionStatus: jest.fn(),
}))

const JUAN = {
	homeStreet: "123 Rizal Avenue",
	barangay: "San Antonio",
	cityProvince: "Quezon City",
}
const PEDRO = { homeStreet: "789 EDSA", barangay: "Wack-Wack", cityProvince: "Mandaluyong City" }

function baseInput(overrides: Partial<SyncNotarialActInput> = {}): SyncNotarialActInput {
	return {
		externalActId: "act-12345678",
		actType: "acknowledgment",
		title: "Deed of Absolute Sale",
		parties: [
			{ name: "Juan Dela Cruz", role: "Principal", address: JUAN },
			{ name: "Pedro Reyes", role: "Witness", address: PEDRO },
			{ name: "Atty. Notary", role: "Notary" },
		],
		executedAt: "2026-09-27T02:00:00.000Z",
		bookNo: "9",
		pageNo: "12",
		description: "Completed successfully",
		sessionMode: "remote",
		notaryFacilityNumber: "NFN-2026-00078",
		notaryPublicNumber: "NPN-2026-00074",
		rollNumber: "RN-12341",
		documentFile: Buffer.from("%PDF-1.4"),
		documentFileName: "deed.pdf",
		...overrides,
	}
}

function json(status: number, body: unknown) {
	return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) }
}

type Call = { url: string; method: string; body: Record<string, unknown> | null }

function mockScApi(opts: { putStatus?: number } = {}) {
	const calls: Call[] = []
	global.fetch = jest.fn(async (url: string | URL, init?: RequestInit) => {
		const u = String(url)
		const method = (init?.method ?? "GET").toUpperCase()
		const body =
			typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : null
		calls.push({ url: u, method, body })

		if (u.includes("cognito-idp")) {
			return json(200, { AuthenticationResult: { IdToken: "id-tok", ExpiresIn: 3600 } })
		}
		if (u.endsWith("/public-use/cs")) return json(200, { commissionStatus: "Active" })
		if (u.endsWith("/public-use/consolidated")) {
			return json(200, {
				message: "Success.",
				notarialRegistryID: "NRID-111",
				notarialRegistryNumber: "NRN-222",
			})
		}
		if (u.endsWith("/upload/presign")) {
			return json(200, {
				files: [
					{ fileName: "deed.pdf", s3Key: "NRN-222-2026-deed.pdf", uploadUrl: "https://s3/put" },
				],
			})
		}
		if (u === "https://s3/put") {
			const status = opts.putStatus ?? 200
			return { ok: status === 200, status, text: async () => "" }
		}
		if (u.endsWith("/upload/confirm")) return json(200, { message: "Success.", filesConfirmed: 1 })
		throw new Error(`Unexpected fetch ${method} ${u}`)
	}) as unknown as typeof fetch
	return calls
}

describe("buildScPartyLists", () => {
	it("sends each party's own address and excludes the notary", () => {
		const { listOfPrincipals, listOfWitness } = buildScPartyLists(baseInput().parties)
		expect(listOfPrincipals).toEqual([{ principalName: "Juan Dela Cruz", principalAddress: JUAN }])
		expect(listOfWitness).toEqual([{ witnessName: "Pedro Reyes", witnessAddress: PEDRO }])
	})

	it("sends blank or partial addresses instead of blocking", () => {
		const { listOfPrincipals, listOfWitness } = buildScPartyLists([
			{ name: "Juan Dela Cruz", role: "Principal", address: null },
			{
				name: "Maria Santos",
				role: "Principal",
				address: { homeStreet: "456 Makati Ave", barangay: "", cityProvince: "" },
			},
			{ name: "Pedro Reyes", role: "Witness" },
		])
		expect(listOfPrincipals).toEqual([
			{
				principalName: "Juan Dela Cruz",
				principalAddress: { homeStreet: "", barangay: "", cityProvince: "" },
			},
			{
				principalName: "Maria Santos",
				principalAddress: { homeStreet: "456 Makati Ave", barangay: "", cityProvince: "" },
			},
		])
		expect(listOfWitness).toEqual([
			{
				witnessName: "Pedro Reyes",
				witnessAddress: { homeStreet: "", barangay: "", cityProvince: "" },
			},
		])
	})

	it("requires at least one principal", () => {
		expect(() => buildScPartyLists([{ name: "Atty. Notary", role: "Notary" }])).toThrow(
			/Principal name is required/
		)
		expect(() => buildScPartyLists([{ name: "Atty. Lee", role: "enp" }])).toThrow(
			/Principal name is required/
		)
	})

	it("treats an added client as a principal and an added ENP as the notary", () => {
		const { listOfPrincipals, listOfWitness } = buildScPartyLists([
			{ name: "Maria Santos", role: "client", address: JUAN },
			{ name: "Atty. Lee", role: "enp" },
			{ name: "Pedro Reyes", role: "witness", address: PEDRO },
		])
		expect(listOfPrincipals).toEqual([{ principalName: "Maria Santos", principalAddress: JUAN }])
		expect(listOfWitness).toEqual([{ witnessName: "Pedro Reyes", witnessAddress: PEDRO }])
	})
})

describe("syncNotarialActToSupremeCourt", () => {
	const originalFetch = global.fetch

	beforeEach(() => clearSupremeCourtTokenCache())
	afterEach(() => {
		global.fetch = originalFetch
		clearSupremeCourtTokenCache()
	})

	it("sends the ENF(P) v1.1 consolidated payload, then uploads the PDF by NRN", async () => {
		const calls = mockScApi()
		const result = await syncNotarialActToSupremeCourt(baseInput())

		expect(result).toEqual({
			notarialRegistryID: "NRID-111",
			notarialRegistryNumber: "NRN-222",
			upload: { status: "uploaded", fileKeys: ["NRN-222-2026-deed.pdf"] },
		})

		expect(calls.map(c => `${c.method} ${c.url.replace(/^https:\/\/[^/]+/, "")}`)).toEqual([
			"POST /",
			"POST /prod/public-use/cs",
			"POST /prod/public-use/consolidated",
			"POST /prod/upload/presign",
			"PUT /put",
			"POST /prod/upload/confirm",
		])

		expect(calls[1]?.body).toEqual({ npn: "NPN-2026-00074", rn: "RN-12341" })
		expect(calls[2]?.body).toEqual({
			notaryFacilityNumber: "NFN-2026-00078",
			notaryPublicNumber: "NPN-2026-00074",
			rollNumber: "RN-12341",
			metaData: {
				dateNotarized: "2026-09-27T02:00:00.000Z",
				notarialActType: "acknowledgments",
				notarialPageNumber: 12,
				notarialBookNumber: 9,
				description: "Deed of Absolute Sale",
				modeOfNotarization: "REN (Remote Electronic Notarization)",
				remarks: "Completed successfully",
				dateUpdated: "2026-09-27T02:00:00.000Z",
			},
			listOfPrincipals: [{ principalName: "Juan Dela Cruz", principalAddress: JUAN }],
			listOfWitness: [{ witnessName: "Pedro Reyes", witnessAddress: PEDRO }],
		})
		expect(calls[5]?.body).toEqual({
			notarialRegistryNumber: "NRN-222",
			notarialDocumentType: "acknowledgments",
			fileKeys: ["NRN-222-2026-deed.pdf"],
		})
	})

	it("reports a failed upload instead of hiding it", async () => {
		mockScApi({ putStatus: 403 })
		const result = await syncNotarialActToSupremeCourt(baseInput())
		expect(result.notarialRegistryNumber).toBe("NRN-222")
		expect(result.upload).toEqual({
			status: "failed",
			error: expect.stringMatching(/S3 PDF upload failed \(403\)/),
		})
	})

	it("reports missing_pdf when no document is available", async () => {
		mockScApi()
		const result = await syncNotarialActToSupremeCourt(baseInput({ documentFile: null }))
		expect(result.upload).toEqual({ status: "missing_pdf" })
	})

	it("still syncs when a principal has no address (sent blank)", async () => {
		const calls = mockScApi()
		const result = await syncNotarialActToSupremeCourt(
			baseInput({ parties: [{ name: "Juan Dela Cruz", role: "Principal" }] })
		)
		expect(result.notarialRegistryNumber).toBe("NRN-222")
		const consolidated = calls.find(c => c.url.endsWith("/public-use/consolidated"))
		expect(consolidated?.body?.listOfPrincipals).toEqual([
			{
				principalName: "Juan Dela Cruz",
				principalAddress: { homeStreet: "", barangay: "", cityProvince: "" },
			},
		])
	})

	it("does not default missing book/page numbers to 1", async () => {
		const calls = mockScApi()
		await expect(syncNotarialActToSupremeCourt(baseInput({ pageNo: null }))).rejects.toThrow(
			/page number is required/
		)
		expect(calls).toHaveLength(0)
	})
})
