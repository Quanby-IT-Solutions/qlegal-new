import { readClientRescheduleMetadata } from "./settle-client-reschedule"

jest.mock("@/config/env.config", () => ({
	env: { NODE_ENV: "test" },
}))
jest.mock("@/common/database/database.client", () => ({ db: {} }))

describe("client reschedule payment metadata", () => {
	it("reads a client reschedule checkout", () => {
		expect(
			readClientRescheduleMetadata({
				kind: "client_reschedule",
				appointmentId: "apt-1",
				scheduledAt: "2026-12-01T09:00:00.000Z",
				rescheduleKey: "client:apt-1:2026-12-01T09:00:00.000Z",
				enpUserId: "enp-1",
			})
		).toEqual({
			kind: "client_reschedule",
			appointmentId: "apt-1",
			scheduledAt: "2026-12-01T09:00:00.000Z",
			rescheduleKey: "client:apt-1:2026-12-01T09:00:00.000Z",
			enpUserId: "enp-1",
		})
	})

	it("ignores other payment metadata", () => {
		expect(readClientRescheduleMetadata({ kind: "meeting" })).toBeNull()
		expect(readClientRescheduleMetadata(null)).toBeNull()
	})
})
