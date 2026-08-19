import { evaluateFirmPairing, firmLogoUrl, pickDirectoryViewerFirmId } from "./firm-scope"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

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
