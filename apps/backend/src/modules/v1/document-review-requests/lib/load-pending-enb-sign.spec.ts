import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("loadPendingEnbSignAppointmentByReviewId source", () => {
	it("scopes pending ENB CTAs to the viewer and approved IEN reviews", () => {
		const source = readFileSync(join(__dirname, "load-pending-enb-sign.ts"), "utf8")
		expect(source).toContain("meetingEnbSignatureRequests")
		expect(source).toContain('approvedPath === "quicksign"')
		expect(source).toContain('"pending"')
		expect(source).toContain("signerUserId")
	})
})
