import { extractHypervergeApplicationStatus } from "./extract-hyperverge-application-status"

describe("extractHypervergeApplicationStatus", () => {
	it("prefers applicationStatus over wrapper success", () => {
		expect(
			extractHypervergeApplicationStatus({
				status: "success",
				result: { applicationStatus: "manually_approved" },
			})
		).toBe("manually_approved")
	})

	it("reads top-level applicationStatus", () => {
		expect(
			extractHypervergeApplicationStatus({
				applicationStatus: "manually_declined",
				status: "success",
			})
		).toBe("manually_declined")
	})

	it("ignores wrapper success/failure/ok when no applicationStatus is present", () => {
		expect(extractHypervergeApplicationStatus({ status: "success" })).toBeNull()
		expect(
			extractHypervergeApplicationStatus({ status: "failure", result: { status: "ok" } })
		).toBeNull()
	})

	it("reads sdkCallback status when applicationStatus is absent", () => {
		expect(
			extractHypervergeApplicationStatus({
				status: "success",
				sdkCallback: { status: "manually_approved" },
			})
		).toBe("manually_approved")
	})

	it("falls back to a real application status", () => {
		expect(extractHypervergeApplicationStatus({ status: "needs_review" })).toBe("needs_review")
		expect(
			extractHypervergeApplicationStatus({
				status: "success",
				result: { status: "auto_declined" },
			})
		).toBe("auto_declined")
	})
})
