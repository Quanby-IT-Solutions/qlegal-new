import { completedAppointmentForOverviewWhere } from "./completed-appointment-for-overview"

jest.mock("@repo/db/schema", () => ({
	appointments: {
		status: "status",
		kind: "kind",
		sessionMode: "sessionMode",
		enbSigningStatus: "enbSigningStatus",
	},
}))

describe("completedAppointmentForOverviewWhere", () => {
	it("exports a drizzle where expression", () => {
		expect(completedAppointmentForOverviewWhere()).toBeDefined()
	})
})
