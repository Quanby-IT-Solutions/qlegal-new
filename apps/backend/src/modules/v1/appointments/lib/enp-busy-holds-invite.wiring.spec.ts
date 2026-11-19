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

	it("exposes busy-holds via invite token or same-firm gate and reuses the day builder", () => {
		expect(contractSource).toContain("listEnpBusyHolds:")
		expect(contractSource).toContain('path: "/appointments/enp-busy-holds"')
		expect(serviceSource).toContain("async listEnpBusyHolds(")
		const methodStart = serviceSource.indexOf("async listEnpBusyHolds(")
		const methodEnd = serviceSource.indexOf("private async buildBusyHoldsForDay(", methodStart)
		const method = serviceSource.slice(methodStart, methodEnd)
		expect(method).toContain("This ENP invite link is no longer valid")
		expect(method).toContain("clientJoinToken")
		expect(method).toContain("personalClientJoinToken")
		expect(method).toContain("assertSameFirmOrIndependent(ctx.userId, enpId")
		expect(method).toContain("buildBusyHoldsForDay(")
		expect(serviceSource).toContain("loadBookedHoldsForOpenSlots(")
		expect(serviceSource).toContain("buildEnpBusyHoldIntervals(")
	})
})
