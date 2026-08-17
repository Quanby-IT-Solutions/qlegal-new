import { mapHypervergeTxnToAdminStatus } from "./map-hyperverge-admin-status"

describe("mapHypervergeTxnToAdminStatus", () => {
	it("keeps HyperVerge dashboard approve/decline distinct from auto outcomes", () => {
		expect(
			mapHypervergeTxnToAdminStatus("success", {
				applicationStatus: "manually_approved",
			})
		).toBe("manually_approved")
		expect(
			mapHypervergeTxnToAdminStatus("success", {
				sdkCallback: { status: "manually_approved" },
			})
		).toBe("manually_approved")
	})

	it("falls back to the stored transaction status", () => {
		expect(mapHypervergeTxnToAdminStatus("success", { status: "success" })).toBe("approved")
		expect(mapHypervergeTxnToAdminStatus("fail", null)).toBe("rejected")
		expect(mapHypervergeTxnToAdminStatus("needs_review", {})).toBe("needs_review")
		expect(mapHypervergeTxnToAdminStatus("started", {})).toBe("in_progress")
	})
})
