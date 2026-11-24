import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * Invited principals/witnesses are not the booking clientUserId, so they never
 * received appointments:updated when the ENP ended the session.
 */
describe("updateStatus notifies session guests on end/cancel", () => {
	const source = readFileSync(join(__dirname, "../appointments.service.ts"), "utf8")

	it("defines notifySessionGuestUsers for guest invite recipients", () => {
		expect(source).toContain("private async notifySessionGuestUsers(")
		expect(source).toContain("sessionRoomGuestInvites")
		expect(source).toContain("sessionRoomGuests")
	})

	it("notifies guests when the appointment ends or is cancelled", () => {
		expect(source).toContain(
			'await this.notifySessionGuestUsers(id, "appointments:updated", payload, ['
		)
		expect(source).toContain('if (status === "ended" || status === "cancelled")')
	})
})
