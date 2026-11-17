import { readFileSync } from "node:fs"
import path from "node:path"

describe("listEnpBusyHolds invite wiring", () => {
	const serviceSource = readFileSync(
		path.join(__dirname, "../appointments.service.ts"),
		"utf8"
	)
	const contractSource = readFileSync(
		path.join(
			__dirname,
			"../../../../../../../packages/contracts/src/modules/v1/appointments/appointments.contract.ts"
		),
		"utf8"
	)

	it("exposes an invite-gated busy-holds route that reuses the day builder", () => {
		expect(contractSource).toContain("listEnpBusyHolds:")
		expect(contractSource).toContain('path: "/appointments/enp-busy-holds"')
		expect(serviceSource).toContain("async listEnpBusyHolds(")
		expect(serviceSource).toContain("This ENP invite link is no longer valid")
		expect(serviceSource).toContain("clientJoinToken")
		expect(serviceSource).toContain("personalClientJoinToken")
		expect(serviceSource).toContain("buildBusyHoldsForDay(")
		expect(serviceSource).toContain("loadBookedHoldsForOpenSlots(")
		expect(serviceSource).toContain("buildEnpBusyHoldIntervals(")
	})
})
