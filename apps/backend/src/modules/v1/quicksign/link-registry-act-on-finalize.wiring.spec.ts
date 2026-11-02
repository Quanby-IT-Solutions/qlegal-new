import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("link reserved registry act on QuickSign finalize", () => {
	const quicksign = readFileSync(join(__dirname, "quicksign.service.ts"), "utf8")
	const registry = readFileSync(
		join(__dirname, "../registry/registry.service.ts"),
		"utf8"
	)

	it("exposes linkDocumentRegistryActToAppointment and uses it after finalize creates an appointment", () => {
		expect(registry).toContain("async linkDocumentRegistryActToAppointment(")
		expect(quicksign).toContain("linkDocumentRegistryActToAppointment")
		expect(quicksign).toMatch(
			/set\(\{ appointmentId: apt\.id[\s\S]*?linkDocumentRegistryActToAppointment/
		)
		expect(quicksign).toMatch(
			/set\(\{ appointmentId: sharedAppointmentId[\s\S]*?linkDocumentRegistryActToAppointment/
		)
	})

	it("also attaches appointmentId when attaching a DocOnChain project to a reserved act", () => {
		expect(registry).toContain("nextAppointmentId")
		expect(registry).toMatch(
			/attachDoconchainProjectToRegistryAct[\s\S]*?appointmentId: nextAppointmentId/
		)
	})
})
