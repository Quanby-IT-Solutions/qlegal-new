import {
	allocateEnbEntries,
	buildAllocationCursor,
	previewEntryNumbers,
	registryFieldsFromEntryNumber,
} from "./enb-entry-allocation"

/** 21 Oct 2026, noon in Manila. */
const OCTOBER = new Date("2026-10-21T04:00:00.000Z")

describe("allocateEnbEntries", () => {
	it("takes the next document and page after existing acts", () => {
		const cursor = buildAllocationCursor({
			referenceDate: OCTOBER,
			yearlyActCount: 14,
			yearlyActNumbers: ["ACT-2026-014"],
			yearlyActEntryNumbers: ["14-002-10-2026"],
			monthPageNos: ["2"],
			monthEntryNumbers: ["14-002-10-2026"],
			lockedEntryNumbers: [],
		})

		expect(allocateEnbEntries(cursor, 1, OCTOBER)).toEqual([
			expect.objectContaining({
				entryNumber: "15-003-10-2026",
				actNumber: "ACT-2026-015",
				bookNo: "10",
				pageNo: "3",
			}),
		])
	})

	it("skips entry numbers already locked on eDST rows that are not acts yet", () => {
		const cursor = buildAllocationCursor({
			referenceDate: OCTOBER,
			yearlyActCount: 14,
			yearlyActNumbers: ["ACT-2026-014"],
			yearlyActEntryNumbers: ["14-002-10-2026"],
			monthPageNos: ["2"],
			monthEntryNumbers: ["14-002-10-2026"],
			lockedEntryNumbers: ["15-003-10-2026"],
		})

		expect(allocateEnbEntries(cursor, 2, OCTOBER).map(slot => slot.entryNumber)).toEqual([
			"16-004-10-2026",
			"17-005-10-2026",
		])
	})

	it("continues after cancelled quote-paid reservations without skipping a gap", () => {
		// Paid quote locked docs 15–16; cancel published incomplete rows with those numbers.
		// The next completed act must be 17 (page 5), not jump past a hidden gap.
		const cursor = buildAllocationCursor({
			referenceDate: OCTOBER,
			yearlyActCount: 16,
			yearlyActNumbers: ["ACT-2026-015", "ACT-2026-016"],
			yearlyActEntryNumbers: ["15-003-10-2026", "16-004-10-2026"],
			monthPageNos: ["3", "4"],
			monthEntryNumbers: ["15-003-10-2026", "16-004-10-2026"],
			lockedEntryNumbers: ["15-003-10-2026", "16-004-10-2026"],
		})

		expect(allocateEnbEntries(cursor, 1, OCTOBER)[0]?.entryNumber).toBe("17-005-10-2026")
	})

	it("reuses a quote-time lock instead of allocating a second number for the same document", () => {
		const locked = "15-003-10-2026"
		const cursor = buildAllocationCursor({
			referenceDate: OCTOBER,
			yearlyActCount: 15,
			yearlyActNumbers: ["ACT-2026-015"],
			yearlyActEntryNumbers: [locked],
			monthPageNos: ["3"],
			monthEntryNumbers: [locked],
			lockedEntryNumbers: [locked],
		})

		expect(
			previewEntryNumbers(
				[
					{ fileObjectId: "doc-a", entryNumber: locked },
					{ fileObjectId: "doc-b", entryNumber: null },
				],
				cursor,
				OCTOBER
			).map(row => row.entryNumber)
		).toEqual([locked, "16-004-10-2026"])
	})

	it("does not reuse a document number when the yearly act count is ahead of parsed numbers", () => {
		const cursor = buildAllocationCursor({
			referenceDate: OCTOBER,
			yearlyActCount: 14,
			yearlyActNumbers: ["ACT-2026-010"],
			yearlyActEntryNumbers: [],
			monthPageNos: ["1"],
			monthEntryNumbers: [],
			lockedEntryNumbers: [],
		})

		expect(allocateEnbEntries(cursor, 1, OCTOBER)[0]?.entryNumber).toBe("15-002-10-2026")
	})
})

describe("previewEntryNumbers", () => {
	it("keeps a locked entry and assigns the next number to the following document", () => {
		const cursor = buildAllocationCursor({
			referenceDate: OCTOBER,
			yearlyActCount: 14,
			yearlyActNumbers: ["ACT-2026-014"],
			yearlyActEntryNumbers: [],
			monthPageNos: ["2"],
			monthEntryNumbers: [],
			lockedEntryNumbers: ["15-003-10-2026"],
		})

		expect(
			previewEntryNumbers(
				[
					{ fileObjectId: "a", entryNumber: "15-003-10-2026" },
					{ fileObjectId: "b", entryNumber: null },
				],
				cursor,
				OCTOBER
			)
		).toEqual([
			{ fileObjectId: "a", entryNumber: "15-003-10-2026", entryNumberLocked: true },
			{ fileObjectId: "b", entryNumber: "16-004-10-2026", entryNumberLocked: false },
		])
	})
})

describe("registryFieldsFromEntryNumber", () => {
	it("rebuilds the act, book, and page from a locked entry", () => {
		expect(registryFieldsFromEntryNumber("15-003-10-2026")).toEqual({
			entryNumber: "15-003-10-2026",
			actNumber: "ACT-2026-015",
			bookNo: "10",
			pageNo: "3",
		})
	})

	it("rejects a value that is not an entry number", () => {
		expect(registryFieldsFromEntryNumber("ACT-2026-015")).toBeNull()
	})
})
