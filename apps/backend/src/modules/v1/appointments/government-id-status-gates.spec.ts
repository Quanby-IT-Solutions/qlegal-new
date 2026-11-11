import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("appointment status government-ID gates", () => {
	const source = readFileSync(join(__dirname, "appointments.service.ts"), "utf8")
	const start = source.indexOf("async updateStatus(")
	const end = source.indexOf("private notifyMeetingRecordingParties(", start)
	const method = source.slice(start, end)

	it("does not confirm a sent quote from updateStatus", () => {
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		expect(method).toContain("A status update cannot confirm a sent quote.")
	})

	it("checks the client's government ID when an ENP confirms a pending booking", () => {
		const pending = method.slice(
			method.indexOf('} else if (row.status === "pending")'),
			method.indexOf('} else if (status === "declined")')
		)
		expect(pending).toContain("assertGovernmentIdAllowsIntake(row.clientUserId)")
	})

	it("checks client KYC on rejoin and on start, and the government ID only when starting", () => {
		const rejoin = method.slice(
			method.indexOf('if (row.status === "in_session")'),
			method.indexOf('if (row.status !== "confirmed")')
		)
		expect(rejoin).toContain('assertProfileKycVerified(row.clientUserId, "client", "meeting")')
		expect(rejoin).toContain('assertProfileKycVerified(row.enpUserId, "enp", "meeting")')
		expect(rejoin).not.toContain("assertGovernmentIdAllowsIntake")

		const starting = method.slice(method.indexOf('if (row.status !== "confirmed")'))
		expect(starting).toContain('assertProfileKycVerified(row.clientUserId, "client", "meeting")')
		expect(starting).toContain("assertGovernmentIdAllowsIntake(row.clientUserId)")
	})
})
