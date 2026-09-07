import { db } from "@/common/database/database.client"

import {
	assertSameFirmOrIndependent,
	enpMayTakeOpenUpload,
	evaluateFirmPairing,
	firmLogoUrl,
	firmSubOrgIdsForClientUsers,
	hasActiveEnterpriseIntakeEngagement,
	pickDirectoryViewerFirmId,
} from "./firm-scope"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

const dbMock = db as unknown as { select: jest.Mock }

function mockSelectLimit(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	dbMock.select.mockReturnValue({ from })
	return { limit, where, from }
}

describe("evaluateFirmPairing", () => {
	it("allows independent client and independent ENP", () => {
		expect(evaluateFirmPairing(null, null)).toBe("ok")
	})

	it("allows the same firm on both sides", () => {
		expect(evaluateFirmPairing("firm-1", "firm-1")).toBe("ok")
	})

	it("rejects a firm ENP with an outsider client", () => {
		expect(evaluateFirmPairing(null, "firm-1")).toBe("mismatch")
	})

	it("rejects a firm client with an independent ENP", () => {
		expect(evaluateFirmPairing("firm-1", null)).toBe("mismatch")
	})

	it("rejects two different firms", () => {
		expect(evaluateFirmPairing("firm-1", "firm-2")).toBe("mismatch")
	})
})

describe("firmLogoUrl", () => {
	it("returns an authenticated files path", () => {
		expect(firmLogoUrl("file-1")).toBe("/v1/files/file-1")
		expect(firmLogoUrl("  ")).toBeNull()
		expect(firmLogoUrl(null)).toBeNull()
	})
})

describe("pickDirectoryViewerFirmId", () => {
	it("prefers the client's firm over ENP or owned-firm membership", () => {
		expect(pickDirectoryViewerFirmId("client-firm", "enp-firm", "owned-firm")).toBe("client-firm")
		expect(pickDirectoryViewerFirmId(null, "enp-firm", "owned-firm")).toBe("enp-firm")
		expect(pickDirectoryViewerFirmId(null, null, "owned-firm")).toBe("owned-firm")
		expect(pickDirectoryViewerFirmId(null, null, null)).toBeNull()
	})
})

describe("hasActiveEnterpriseIntakeEngagement", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns true when an active intake submission links client and ENP", async () => {
		mockSelectLimit([{ id: "sub-1" }])
		await expect(hasActiveEnterpriseIntakeEngagement("client-1", "enp-1")).resolves.toBe(true)
	})

	it("returns false when no intake submission exists", async () => {
		mockSelectLimit([])
		await expect(hasActiveEnterpriseIntakeEngagement("client-1", "enp-1")).resolves.toBe(false)
	})
})

describe("assertSameFirmOrIndependent", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("allows independent client with firm ENP when enterprise intake is active", async () => {
		let call = 0
		dbMock.select.mockImplementation(() => {
			call += 1
			const limit = jest
				.fn()
				.mockResolvedValue(
					call === 1
						? [{ firmSubOrgId: null, kind: "firm", deletedAt: null }]
						: call === 2
							? [{ subOrgId: "firm-1", kind: "firm", deletedAt: null }]
							: [{ id: "intake-sub-1" }]
				)
			return {
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({ limit }),
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockReturnValue({ limit }),
					}),
					leftJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockReturnValue({ limit }),
					}),
				}),
			}
		})

		await expect(assertSameFirmOrIndependent("client-1", "enp-1")).resolves.toBeUndefined()
	})
})

describe("firmSubOrgIdsForClientUsers", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	function mockJoinedRows(rows: unknown[]) {
		const where = jest.fn().mockResolvedValue(rows)
		const leftJoin = jest.fn().mockReturnValue({ where })
		dbMock.select.mockReturnValue({ from: jest.fn().mockReturnValue({ leftJoin }) })
	}

	it("reports the firm for firm clients and null for everyone else", async () => {
		mockJoinedRows([
			{ userId: "client-1", firmSubOrgId: "firm-1", kind: "firm", deletedAt: null },
			// A personal workspace is not a firm, and a deleted firm is not one either.
			{ userId: "client-2", firmSubOrgId: "personal-1", kind: "personal", deletedAt: null },
			{ userId: "client-3", firmSubOrgId: "firm-2", kind: "firm", deletedAt: new Date() },
		])

		const byUser = await firmSubOrgIdsForClientUsers([
			"client-1",
			"client-2",
			"client-3",
			"client-4",
		])

		expect(byUser.get("client-1")).toBe("firm-1")
		expect(byUser.get("client-2")).toBeNull()
		expect(byUser.get("client-3")).toBeNull()
		// A client with no profile row at all is still answered, as independent.
		expect(byUser.get("client-4")).toBeNull()
	})

	it("does not query for an empty list", async () => {
		await expect(firmSubOrgIdsForClientUsers([])).resolves.toEqual(new Map())
		expect(dbMock.select).not.toHaveBeenCalled()
	})
})

describe("enpMayTakeOpenUpload", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	/** The client lookup runs first, then the ENP's — both `select(...).…limit(1)`. */
	function mockPairing(
		client: { firmSubOrgId: string | null },
		enp: { subOrgId: string; kind: string }
	) {
		let call = 0
		dbMock.select.mockImplementation(() => {
			call += 1
			const limit = jest
				.fn()
				.mockResolvedValue(
					call === 1
						? [{ firmSubOrgId: client.firmSubOrgId, kind: "firm", deletedAt: null }]
						: [{ subOrgId: enp.subOrgId, kind: enp.kind, deletedAt: null }]
				)
			return {
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({ limit }),
					innerJoin: jest.fn().mockReturnValue({ where: jest.fn().mockReturnValue({ limit }) }),
					leftJoin: jest.fn().mockReturnValue({ where: jest.fn().mockReturnValue({ limit }) }),
				}),
			}
		})
	}

	it("lets a firm's notary take that firm's client", async () => {
		mockPairing({ firmSubOrgId: "firm-1" }, { subOrgId: "firm-1", kind: "firm" })
		await expect(enpMayTakeOpenUpload("client-1", "enp-1")).resolves.toBe(true)
	})

	it("keeps a firm client's upload away from an independent notary", async () => {
		mockPairing({ firmSubOrgId: "firm-1" }, { subOrgId: "personal-1", kind: "personal" })
		await expect(enpMayTakeOpenUpload("client-1", "enp-1")).resolves.toBe(false)
	})

	it("keeps the marketplace away from a firm's notary", async () => {
		mockPairing({ firmSubOrgId: null }, { subOrgId: "firm-1", kind: "firm" })
		await expect(enpMayTakeOpenUpload("client-1", "enp-1")).resolves.toBe(false)
	})

	it("lets an independent notary take a marketplace upload", async () => {
		mockPairing({ firmSubOrgId: null }, { subOrgId: "personal-1", kind: "personal" })
		await expect(enpMayTakeOpenUpload("client-1", "enp-1")).resolves.toBe(true)
	})

	it("refuses across two different firms", async () => {
		mockPairing({ firmSubOrgId: "firm-1" }, { subOrgId: "firm-2", kind: "firm" })
		await expect(enpMayTakeOpenUpload("client-1", "enp-1")).resolves.toBe(false)
	})
})
