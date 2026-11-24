import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("REN live reschedule wiring", () => {
	const appointmentsSource = readFileSync(join(__dirname, "../appointments.service.ts"), "utf8")
	const tokensSource = readFileSync(join(__dirname, "../../tokens/tokens.service.ts"), "utf8")

	it("charges 1 Qredit and ends rooms when rescheduling a live REN meeting", () => {
		expect(appointmentsSource).toContain("analyzeRenLiveReschedule")
		expect(appointmentsSource).toContain("chargeEnpRenRescheduleToken")
		expect(appointmentsSource).toContain("endRoomForAppointment")
		expect(appointmentsSource).toContain("renRescheduleLeftoverMinutes")
		expect(appointmentsSource).not.toContain("keepsSingleMeetingLive")
		expect(appointmentsSource).toMatch(
			/if \(row\.status === "in_session"\) roomEndIds\.add\(appointmentId\)/
		)
		expect(appointmentsSource).toMatch(
			/if \(wasLive\) \{\s*await this\.tokens\.chargeEnpRenRescheduleToken\(/
		)
		expect(appointmentsSource).toMatch(
			/endRoomForAppointment\(id, \{ reason: "rescheduled" \}\)/
		)
		expect(tokensSource).toContain('entryType: "ren_reschedule"')
		expect(tokensSource).toContain("ren_in_session_reschedule")
		expect(tokensSource).toMatch(
			/chargeEnpRenRescheduleToken[\s\S]*prepareEnpSpend[\s\S]*applyEnpSpendTx[\s\S]*if \(!applied\)[\s\S]*You need at least 1 Qredit \(PHP 50\) to reschedule a live REN meeting/
		)
	})

	it("gates confirmed to in_session starts on the signer schedule window", () => {
		expect(appointmentsSource).toContain("formatRenMeetingStartBlockedMessage")
		expect(appointmentsSource).toMatch(
			/sessionUsesVideoMeeting\(row\.sessionMode\)[\s\S]*formatRenMeetingStartBlockedMessage/
		)
		expect(appointmentsSource).toMatch(/canRejoin:\s*false/)
	})

	it("skips online payment coverage for billed billing-arrangement starts", () => {
		expect(appointmentsSource).toContain("meetingStartRequiresOnlinePaymentCoverage")
		expect(appointmentsSource).toMatch(
			/meetingStartRequiresOnlinePaymentCoverage\([\s\S]*bookingPaymentMethod:\s*row\.bookingPaymentMethod/
		)
	})
})
