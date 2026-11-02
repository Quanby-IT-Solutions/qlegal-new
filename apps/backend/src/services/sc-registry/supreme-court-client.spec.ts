import {
	clearSupremeCourtTokenCache,
	formatScDate,
	getSupremeCourtAccessToken,
	isCompleteScAddress,
	mapRegistryActTypeToSc,
	resolveModeOfNotarization,
	scAddressFromProfile,
	supremeCourtRequest,
	uploadEnbToSupremeCourt,
	uploadNotarialPdfToSupremeCourt,
} from "./supreme-court-client"

jest.mock("@/config/env.config", () => ({
	env: {
		SUPREME_COURT_API_URL: "https://enotary.judiciary.gov.ph/prod",
		SUPREME_COURT_AUTH_URL: "https://cognito-idp.ap-southeast-1.amazonaws.com/",
		SUPREME_COURT_CLIENT_ID: "test-client-id",
		SUPREME_COURT_USERNAME: "enfp@example.com",
		SUPREME_COURT_PASSWORD: "test-password",
		SUPREME_COURT_NFN: "NFN-2026-00001",
	},
}))

jest.mock("@/modules/v1/auth-profile/lib/enp-commission-validation", () => ({
	isScCommissionStatusBlocked: (s: string) => s === "inactive" || s === "expired",
	normalizeScCommissionStatus: (s: string) => s.trim().toLowerCase(),
}))

function jsonResponse(status: number, body: unknown) {
	return {
		ok: status >= 200 && status < 300,
		status,
		text: async () => JSON.stringify(body),
	}
}

describe("mapRegistryActTypeToSc", () => {
	it("maps registry types to ENF(P) guide values", () => {
		expect(mapRegistryActTypeToSc("acknowledgment")).toBe("acknowledgments")
		expect(mapRegistryActTypeToSc("jurat")).toBe("jurats")
		expect(mapRegistryActTypeToSc("affidavit")).toBe("jurats")
		expect(mapRegistryActTypeToSc("oath")).toBe("oaths and affirmations")
		expect(mapRegistryActTypeToSc("copy_certification")).toBe("copy certifications")
		expect(mapRegistryActTypeToSc("signature_witnessing")).toBe("signature witnessing")
		expect(mapRegistryActTypeToSc("deed_of_sale")).toBe("acknowledgments")
		expect(mapRegistryActTypeToSc("unknown_type")).toBe("acknowledgments")
	})
})

describe("resolveModeOfNotarization", () => {
	it("maps session modes to IEN / REN strings", () => {
		expect(resolveModeOfNotarization("in_person")).toBe("IEN (In-Person Electronic Notarization)")
		expect(resolveModeOfNotarization("remote")).toBe("REN (Remote Electronic Notarization)")
		expect(resolveModeOfNotarization("hybrid")).toBe("REN (Remote Electronic Notarization)")
		expect(resolveModeOfNotarization(null)).toBe("REN (Remote Electronic Notarization)")
	})
})

describe("formatScDate", () => {
	it("returns full ISO 8601 datetime", () => {
		const iso = formatScDate("2026-07-23T10:00:00.000Z")
		expect(iso).toBe("2026-07-23T10:00:00.000Z")
		expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
	})
})

describe("getSupremeCourtAccessToken", () => {
	const originalFetch = global.fetch

	beforeEach(() => {
		clearSupremeCourtTokenCache()
	})

	afterEach(() => {
		global.fetch = originalFetch
		clearSupremeCourtTokenCache()
		jest.restoreAllMocks()
	})

	it("prefers IdToken over AccessToken", async () => {
		global.fetch = jest.fn().mockResolvedValue(
			jsonResponse(200, {
				AuthenticationResult: {
					IdToken: "id-token-value",
					AccessToken: "access-token-value",
					ExpiresIn: 3600,
				},
			})
		) as unknown as typeof fetch

		await expect(getSupremeCourtAccessToken()).resolves.toBe("id-token-value")
	})

	it("falls back to AccessToken when IdToken is missing", async () => {
		global.fetch = jest.fn().mockResolvedValue(
			jsonResponse(200, {
				AuthenticationResult: {
					AccessToken: "access-only",
					ExpiresIn: 3600,
				},
			})
		) as unknown as typeof fetch

		await expect(getSupremeCourtAccessToken()).resolves.toBe("access-only")
	})
})

describe("supremeCourtRequest", () => {
	const originalFetch = global.fetch

	afterEach(() => {
		global.fetch = originalFetch
		jest.restoreAllMocks()
	})

	it("surfaces json.detail in error messages", async () => {
		global.fetch = jest
			.fn()
			.mockResolvedValue(
				jsonResponse(400, { detail: "Invalid Notary Public Number or Roll Number." })
			) as unknown as typeof fetch

		await expect(
			supremeCourtRequest("POST", "/public-use/cs", { npn: "x", rn: "y" }, "tok")
		).rejects.toThrow(/Invalid Notary Public Number or Roll Number/)
	})

	it("retries HTTP 429 with backoff, then succeeds", async () => {
		jest.useFakeTimers()
		const rateLimited = {
			...jsonResponse(429, { message: "Too Many Requests" }),
			headers: new Headers(),
		}
		global.fetch = jest
			.fn()
			.mockResolvedValueOnce(rateLimited)
			.mockResolvedValueOnce(rateLimited)
			.mockResolvedValueOnce(
				jsonResponse(200, { commissionStatus: "Active" })
			) as unknown as typeof fetch

		const pending = supremeCourtRequest("POST", "/public-use/cs", { npn: "x", rn: "y" }, "tok")
		await jest.advanceTimersByTimeAsync(1_000)
		await jest.advanceTimersByTimeAsync(2_000)
		await expect(pending).resolves.toEqual({ commissionStatus: "Active" })
		expect(global.fetch).toHaveBeenCalledTimes(3)
		jest.useRealTimers()
	})
})

describe("isCompleteScAddress / scAddressFromProfile", () => {
	it("rejects missing parts and placeholders", () => {
		expect(isCompleteScAddress(null)).toBe(false)
		expect(
			isCompleteScAddress({ homeStreet: "N/A", barangay: "N/A", cityProvince: "Philippines" })
		).toBe(false)
		expect(
			isCompleteScAddress({ homeStreet: "1 Rizal", barangay: "", cityProvince: "Makati" })
		).toBe(false)
		expect(
			isCompleteScAddress({ homeStreet: "1 Rizal", barangay: "Poblacion", cityProvince: "Makati" })
		).toBe(true)
	})

	it("builds a trimmed address only when complete", () => {
		expect(
			scAddressFromProfile({
				homeStreet: " 1 Rizal ",
				barangay: "Poblacion",
				cityProvince: "Makati",
			})
		).toEqual({ homeStreet: "1 Rizal", barangay: "Poblacion", cityProvince: "Makati" })
		expect(
			scAddressFromProfile({ homeStreet: "1 Rizal", barangay: null, cityProvince: "Makati" })
		).toBe(null)
	})
})

describe("uploadNotarialPdfToSupremeCourt", () => {
	const originalFetch = global.fetch

	afterEach(() => {
		global.fetch = originalFetch
		jest.restoreAllMocks()
	})

	it("runs presign → PUT → confirm with NRN and document type", async () => {
		const uploadUrl = "https://s3.example.com/upload?sig=1"
		const s3Key = "NRN-abc-2026-deed.pdf"

		global.fetch = jest.fn(async (url: string | URL, init?: RequestInit) => {
			const u = String(url)
			const method = (init?.method ?? "GET").toUpperCase()

			if (u.includes("/upload/presign") && method === "POST") {
				const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>
				expect(body.notarialRegistryNumber).toBe("NRN-abc")
				expect(body.notarialDocumentType).toBe("acknowledgments")
				expect(body.files).toEqual([{ fileName: "deed.pdf", contentType: "application/pdf" }])
				return jsonResponse(200, {
					message: "Presigned URLs generated.",
					files: [{ fileName: "deed.pdf", s3Key, uploadUrl }],
				})
			}

			if (u === uploadUrl && method === "PUT") {
				expect((init?.headers as Record<string, string>)?.["Content-Type"]).toBe("application/pdf")
				return { ok: true, status: 200, text: async () => "" }
			}

			if (u.includes("/upload/confirm") && method === "POST") {
				const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>
				expect(body).toEqual({
					notarialRegistryNumber: "NRN-abc",
					notarialDocumentType: "acknowledgments",
					fileKeys: [s3Key],
				})
				return jsonResponse(200, { message: "Success.", filesConfirmed: 1 })
			}

			throw new Error(`Unexpected fetch: ${method} ${u}`)
		}) as unknown as typeof fetch

		await expect(
			uploadNotarialPdfToSupremeCourt({
				token: "id-tok",
				nrn: "NRN-abc",
				pdfBytes: Buffer.from("%PDF-1.4"),
				fileName: "deed.pdf",
				notarialDocumentType: "acknowledgments",
			})
		).resolves.toEqual({ fileKeys: [s3Key] })

		const urls = (global.fetch as jest.Mock).mock.calls.map(call => String(call[0]))
		expect(urls).toEqual([
			"https://enotary.judiciary.gov.ph/prod/upload/presign",
			uploadUrl,
			"https://enotary.judiciary.gov.ph/prod/upload/confirm",
		])
	})

	it("requires NRN", async () => {
		await expect(
			uploadNotarialPdfToSupremeCourt({
				token: "tok",
				nrn: "  ",
				pdfBytes: Buffer.from("x"),
				fileName: "a.pdf",
				notarialDocumentType: "jurats",
			})
		).rejects.toThrow(/NRN is required/)
	})
})

describe("uploadEnbToSupremeCourt", () => {
	const originalFetch = global.fetch
	const args = {
		token: "id-tok",
		notaryFacilityNumber: "NFN-2026-00001",
		notaryPublicNumber: "NPN-2026-00074",
		notarialBookNumber: 10,
		year: 2026,
		month: 10,
		pdfBytes: Buffer.from("%PDF-1.4"),
	}

	afterEach(() => {
		global.fetch = originalFetch
		jest.restoreAllMocks()
	})

	it("requests a presigned URL then PUTs the PDF without a confirm step", async () => {
		const uploadUrl = "https://s3.example.com/enb/book-10.pdf?sig=1"
		const s3Key = "enb/NFN-2026-00001/NPN-2026-00074/2026/10/book-10.pdf"

		global.fetch = jest.fn(async (url: string | URL, init?: RequestInit) => {
			const u = String(url)
			const method = (init?.method ?? "GET").toUpperCase()

			if (u.endsWith("/enb/upload") && method === "POST") {
				expect(JSON.parse(String(init?.body ?? "{}"))).toEqual({
					notaryFacilityNumber: "NFN-2026-00001",
					notaryPublicNumber: "NPN-2026-00074",
					notarialBookNumber: 10,
					year: 2026,
					month: 10,
				})
				return jsonResponse(200, {
					message: "Presigned URL generated",
					documentId: "doc-1",
					uploadUrl,
					s3Key,
					expiresIn: 3600,
				})
			}

			if (u === uploadUrl && method === "PUT") {
				const headers = init?.headers as Record<string, string>
				expect(headers["Content-Type"]).toBe("application/pdf")
				expect(headers.Authorization).toBeUndefined()
				return { ok: true, status: 200, text: async () => "" }
			}

			throw new Error(`Unexpected fetch: ${method} ${u}`)
		}) as unknown as typeof fetch

		await expect(uploadEnbToSupremeCourt(args)).resolves.toEqual({
			status: "uploaded",
			documentId: "doc-1",
			s3Key,
		})
		expect((global.fetch as jest.Mock).mock.calls).toHaveLength(2)
	})

	it("reports 409 as already_exists instead of throwing", async () => {
		global.fetch = jest.fn(async () =>
			jsonResponse(409, {
				detail:
					"ENB already exists for NFN-2026-00001 / NPN-2026-00074 / Year 2026 / Month 10 / Book 10",
			})
		) as unknown as typeof fetch

		await expect(uploadEnbToSupremeCourt(args)).resolves.toEqual({
			status: "already_exists",
			detail:
				"ENB already exists for NFN-2026-00001 / NPN-2026-00074 / Year 2026 / Month 10 / Book 10",
		})
	})

	it("rejects a non-positive book number before calling SC", async () => {
		global.fetch = jest.fn() as unknown as typeof fetch
		await expect(uploadEnbToSupremeCourt({ ...args, notarialBookNumber: 0 })).rejects.toThrow(
			/positive integer/
		)
		expect(global.fetch).not.toHaveBeenCalled()
	})
})
