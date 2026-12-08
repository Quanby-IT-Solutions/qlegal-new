import { fieldsTouchCtcCopyPages } from "./qsign-ctc-fields"

describe("fieldsTouchCtcCopyPages (RON-216)", () => {
	it("is false for no fields (the ENP completes the plot with nothing placed)", () => {
		expect(fieldsTouchCtcCopyPages([], 2)).toBe(false)
	})

	it("is true for a field on any of the copy's own pages", () => {
		expect(fieldsTouchCtcCopyPages([{ page: 1 }], 2)).toBe(true)
		expect(fieldsTouchCtcCopyPages([{ page: 2 }], 2)).toBe(true)
	})

	it("allows the system's field on the Certification of True Copy page", () => {
		expect(fieldsTouchCtcCopyPages([{ page: 3 }], 2)).toBe(false)
	})
})
