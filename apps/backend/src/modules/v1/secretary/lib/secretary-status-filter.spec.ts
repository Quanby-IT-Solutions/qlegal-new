import { parseSecretaryStatusFilter } from "./secretary-status-filter"

describe("parseSecretaryStatusFilter", () => {
	it("returns an empty list when status is missing", () => {
		expect(parseSecretaryStatusFilter(undefined)).toEqual([])
		expect(parseSecretaryStatusFilter("")).toEqual([])
	})

	it("keeps a single status", () => {
		expect(parseSecretaryStatusFilter("pending")).toEqual(["pending"])
	})

	it("splits unique trimmed statuses for closed uploads and booked appointments", () => {
		expect(parseSecretaryStatusFilter("rejected, declined,cancelled,rejected")).toEqual([
			"rejected",
			"declined",
			"cancelled",
		])
	})
})
