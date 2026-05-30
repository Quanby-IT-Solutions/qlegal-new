import {
	formatDcCommissionValidUntil,
	formatDcIbpDate,
	formatDcPtrOrMcleDate,
	formatDcRollDate,
} from "./build-doconchain-document-stamp"

describe("DocOnChain seal date formatting", () => {
	it("formats roll date like DocOnChain sample", () => {
		expect(formatDcRollDate(new Date("2018-06-05T12:00:00.000Z"))).toBe("5 June 2018")
	})

	it("formats commission validity like DocOnChain sample", () => {
		expect(formatDcCommissionValidUntil(new Date("2025-12-31T12:00:00.000Z"))).toBe(
			"Dec 31, 2025"
		)
	})

	it("formats PTR / MCLE dates like DocOnChain sample", () => {
		expect(formatDcPtrOrMcleDate(new Date("2025-01-02T12:00:00.000Z"))).toBe("Jan 02, 2025")
		expect(formatDcPtrOrMcleDate(new Date("2024-06-12T12:00:00.000Z"))).toBe("Jun 12, 2024")
	})

	it("passes through IBP display text or formats legacy YMD", () => {
		expect(formatDcIbpDate("Dec 18, 2024 (for 2025)")).toBe("Dec 18, 2024 (for 2025)")
		expect(formatDcIbpDate("2024-12-18")).toBe("Dec 18, 2024")
	})
})
