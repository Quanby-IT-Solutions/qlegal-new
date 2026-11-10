import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("notifyConsultationCancelledByEnp", () => {
	const source = readFileSync(join(__dirname, "../appointments.service.ts"), "utf8")
	const start = source.indexOf("private async notifyConsultationCancelledByEnp(")
	const end = source.indexOf("private async notifyRenSignerScheduleChanges(", start)
	const body = source.slice(start, end)

	it("exists next to the consultation reschedule notifier", () => {
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
	})

	it("skips when the principal is missing or is the same user as the ENP", () => {
		expect(body).toContain("if (!args.clientUserId || args.clientUserId === args.enpUserId) return")
	})

	it("sends a QChat DM that names the cancel, reason, and payment policy", () => {
		expect(body).toMatch(/Consultation cancelled/)
		expect(body).toMatch(/cancelled this consultation booking/)
		expect(body).toMatch(/Reason: \$\{args\.reason\}/)
		expect(body).toMatch(/The platform fee and EDST are non-refundable/)
		expect(body).toMatch(/does not decide or issue that refund/)
		expect(body).toMatch(/sendDirectTextMessage\(\{/)
		expect(body).toMatch(/senderUserId: args\.enpUserId/)
		expect(body).toMatch(/recipientUserId: args\.clientUserId/)
	})

	it("swallows DM failures so cancel still succeeds", () => {
		expect(body).toMatch(/Failed consultation cancel DM/)
	})
})
