import { decideMeetingDcPasswordAction } from "./meeting-dc-password-action"

describe("decideMeetingDcPasswordAction", () => {
	it("reuses projects that already have a document password", () => {
		expect(
			decideMeetingDcPasswordAction({
				documentPassword: "abcDEF123456",
				plotCompletedAt: new Date(),
				status: "pending_signatures",
			})
		).toEqual({ action: "reuse" })
	})

	it("recreates before plot when password is missing", () => {
		expect(
			decideMeetingDcPasswordAction({
				documentPassword: null,
				plotCompletedAt: null,
			})
		).toEqual({ action: "recreate", reason: "missing_password_before_plot" })
	})

	it("recreates after plot when still unsealed so DocOnChain can receive document_password", () => {
		expect(
			decideMeetingDcPasswordAction({
				documentPassword: "  ",
				plotCompletedAt: new Date(),
				notarizedFileObjectId: null,
				status: "pending_signatures",
			})
		).toEqual({ action: "recreate", reason: "missing_password_after_plot_unsealed" })
	})

	it("fails when the sealed/completed archive already lacks a password", () => {
		expect(
			decideMeetingDcPasswordAction({
				documentPassword: null,
				plotCompletedAt: new Date(),
				notarizedFileObjectId: "file-sealed",
				status: "completed",
			})
		).toEqual({ action: "fail", reason: "missing_password_sealed" })
	})
})
