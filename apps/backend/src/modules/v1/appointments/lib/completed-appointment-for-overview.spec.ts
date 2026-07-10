import { completedAppointmentForOverviewWhere } from "./completed-appointment-for-overview"

describe("completedAppointmentForOverviewWhere", () => {
	it("exports a drizzle where expression", () => {
		expect(completedAppointmentForOverviewWhere()).toBeDefined()
	})
})
