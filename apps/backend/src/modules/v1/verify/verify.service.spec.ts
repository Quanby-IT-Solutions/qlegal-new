import type { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"

import { VerifyService } from "./verify.service"

const dbSelect = jest.fn()

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: (...args: unknown[]) => dbSelect(...args),
	},
}))

jest.mock("@/config/env.config", () => ({
	env: {},
	doconchainDevMockOnFailure: () => false,
	doconchainOrgEmailFallback: () => "org@example.test",
}))

type RegistryContext = {
	actId: string | null
	actNumber: string | null
	title: string | null
	enpName: string | null
	executedAt: string | null
	enpEmail: string | null
	doconchainProjectUuid: string | null
}

const empty: RegistryContext = {
	actId: null,
	actNumber: null,
	title: null,
	enpName: null,
	executedAt: null,
	enpEmail: null,
	doconchainProjectUuid: null,
}

const found: RegistryContext = {
	actId: "act-1",
	actNumber: "16-002-11-2026",
	title: "Affidavit of Loss",
	enpName: "Atty. Elena Reyes",
	executedAt: "2026-11-02T08:00:00.000Z",
	enpEmail: "lawyer@example.test",
	doconchainProjectUuid: "proj-1",
}

function doconchain(projectUuid: string | null): DoconchainAdapterService {
	return {
		isConfigured: () => true,
		getAccessToken: jest.fn().mockResolvedValue("token"),
		clearTokenCacheForEmail: jest.fn(),
		resolveDoconchainVerifyUserUuid: jest.fn().mockResolvedValue({ uuid: "user-1" }),
		verifyDocumentAuthenticity: jest.fn().mockResolvedValue({
			ok: true,
			status: "verified",
			documentCode: "CODE-1",
			projectUuid,
			verificationUuid: null,
			message: "Verified",
			verifiedAt: null,
		}),
	} as unknown as DoconchainAdapterService
}

/** The register lookup, stubbed: it reads the database, which this test does not have. */
function stubRegistry(service: VerifyService, ...answers: RegistryContext[]) {
	const spy = jest.spyOn(
		service as unknown as { loadRegistryContext: (input: unknown) => Promise<RegistryContext> },
		"loadRegistryContext"
	)
	for (const answer of answers) spy.mockResolvedValueOnce(answer)
	return spy
}

/** Skip the local ledger so these cases exercise the live DocOnChain path. */
function skipLocalLedger(service: VerifyService) {
	return jest
		.spyOn(
			service as unknown as {
				verifyFromLocalLedger: (input: unknown) => Promise<null>
			},
			"verifyFromLocalLedger"
		)
		.mockResolvedValue(null)
}

beforeEach(() => {
	dbSelect.mockReset()
})

describe("VerifyService.verifyDocument register details", () => {
	it("reads the register by the project DocOnChain names when a code alone found none", async () => {
		const service = new VerifyService(doconchain("proj-1"))
		skipLocalLedger(service)
		const lookup = stubRegistry(service, empty, found)

		const result = await service.verifyDocument({ code: "CODE-1" })

		expect(lookup).toHaveBeenCalledTimes(2)
		expect(lookup).toHaveBeenLastCalledWith({ projectUuid: "proj-1" })
		expect(result.isValid).toBe(true)
		expect(result.enpName).toBe("Atty. Elena Reyes")
		expect(result.actNumber).toBe("16-002-11-2026")
		expect(result.executedAt).toBe("2026-11-02T08:00:00.000Z")
		expect(result.documentId).toBe("act-1")
	})

	it("does not read the register twice when the act number already found it", async () => {
		const service = new VerifyService(doconchain("proj-1"))
		skipLocalLedger(service)
		const lookup = stubRegistry(service, found)

		const result = await service.verifyDocument({ code: "CODE-1", actNumber: "16-002-11-2026" })

		expect(lookup).toHaveBeenCalledTimes(1)
		expect(result.enpName).toBe("Atty. Elena Reyes")
	})

	it("leaves the details empty when DocOnChain names no project", async () => {
		const service = new VerifyService(doconchain(null))
		skipLocalLedger(service)
		const lookup = stubRegistry(service, empty)

		const result = await service.verifyDocument({ code: "CODE-1" })

		expect(lookup).toHaveBeenCalledTimes(1)
		expect(result.isValid).toBe(true)
		expect(result.enpName).toBeNull()
		expect(result.actNumber).toBeNull()
	})
})

describe("VerifyService.verifyDocument local ledger", () => {
	it("returns the local ledger hit without calling DocOnChain", async () => {
		const dc = doconchain("proj-1")
		const service = new VerifyService(dc)
		const act = {
			id: "act-local",
			actNumber: "16-010-11-2026",
			title: "Deed of Absolute Sale",
			description: "qlegal-dc:proj-local|qlegal-file:file-1|qlegal-dc-code:VAULT-99",
			enpUserId: "enp-1",
			executedAt: new Date("2026-11-10T08:00:00.000Z"),
		}
		jest
			.spyOn(
				service as unknown as {
					findActByDocumentCode: (code: string) => Promise<typeof act | null>
				},
				"findActByDocumentCode"
			)
			.mockResolvedValue(act)
		jest
			.spyOn(
				service as unknown as { loadEnpDisplayName: (id: string) => Promise<string | null> },
				"loadEnpDisplayName"
			)
			.mockResolvedValue("Atty. Local Ledger")
		dbSelect.mockReturnValue({
			from: () => ({
				where: () => ({
					limit: async () => [{ title: "Deed of Absolute Sale", notarizedFileObjectId: "file-archived" }],
				}),
			}),
		})

		const result = await service.verifyDocument({ code: "VAULT-99" })

		expect(result.isValid).toBe(true)
		expect(result.documentCode).toBe("VAULT-99")
		expect(result.actNumber).toBe("16-010-11-2026")
		expect(result.enpName).toBe("Atty. Local Ledger")
		expect(result.message).toContain("local sealed document ledger")
		expect(dc.getAccessToken).not.toHaveBeenCalled()
		expect(dc.verifyDocumentAuthenticity).not.toHaveBeenCalled()
	})

	it("falls through to DocOnChain when the local ledger has no matching code", async () => {
		const dc = doconchain("proj-1")
		const service = new VerifyService(dc)
		skipLocalLedger(service)
		stubRegistry(service, found)

		const result = await service.verifyDocument({ code: "CODE-1", actNumber: "16-002-11-2026" })

		expect(result.isValid).toBe(true)
		expect(dc.verifyDocumentAuthenticity).toHaveBeenCalled()
	})
})
