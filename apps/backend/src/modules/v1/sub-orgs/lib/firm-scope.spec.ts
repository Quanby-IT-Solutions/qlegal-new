import { db } from "@/common/database/database.client"

import {
	assertSameFirmOrIndependent,
	evaluateFirmPairing,
	firmLogoUrl,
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
