import { GoogleCalendarService } from "./google-calendar.service"

jest.mock("@repo/db/schema", () => ({}))
jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		readonly code: string

		constructor(code: string, options?: { message?: string }) {
			super(options?.message ?? code)
			this.code = code
		}
	},
}))
jest.mock("@/common/database/database.client", () => ({ db: {} }))
jest.mock("@/common/security/envelope-encryption", () => ({
	decryptEnvelopeString: jest.fn(),
	encryptEnvelopeString: jest.fn(),
}))
jest.mock("@/config/env.config", () => ({
	env: {},
	publicAppUrl: () => "http://localhost:3000",
}))
jest.mock("@/modules/v1/secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn(),
}))
jest.mock("googleapis", () => ({ google: {} }))

type TestService = {
	assertSlotsAvailable: GoogleCalendarService["assertSlotsAvailable"]
	connectionForUser: jest.Mock
	calendarClient: jest.Mock
	recordConnectionError: jest.Mock
}

function createService(): {
	service: TestService
	query: jest.Mock
} {
	const service = new GoogleCalendarService() as unknown as TestService
	const query = jest.fn()
	service.connectionForUser = jest.fn()
	service.calendarClient = jest.fn(() => ({ calendar: { freebusy: { query } } }))
	service.recordConnectionError = jest.fn()
	return { service, query }
}

describe("GoogleCalendarService slot availability", () => {
	it("does not require a calendar connection", async () => {
		const { service, query } = createService()
		service.connectionForUser.mockResolvedValue(null)

		await expect(
			service.assertSlotsAvailable("enp-1", ["2030-09-10T08:00:00.000Z"], 60)
		).resolves.toBeUndefined()
		expect(query).not.toHaveBeenCalled()
	})

	it("rejects offered times that overlap a connected calendar", async () => {
		const { service, query } = createService()
		service.connectionForUser.mockResolvedValue({
			id: "connection-1",
			selectedCalendarId: "primary",
			status: "connected",
		})
		query.mockResolvedValue({
			data: {
				calendars: {
					primary: {
						busy: [{ start: "2030-09-10T08:30:00.000Z", end: "2030-09-10T09:30:00.000Z" }],
					},
				},
			},
		})

		await expect(
			service.assertSlotsAvailable("enp-1", ["2030-09-10T08:00:00.000Z"], 60)
		).rejects.toMatchObject({ code: "CONFLICT" })
		expect(service.recordConnectionError).not.toHaveBeenCalled()
	})

	it("allows offered times with no overlapping calendar events", async () => {
		const { service, query } = createService()
		service.connectionForUser.mockResolvedValue({
			id: "connection-1",
			selectedCalendarId: "primary",
			status: "connected",
		})
		query.mockResolvedValue({ data: { calendars: { primary: { busy: [] } } } })

		await expect(
			service.assertSlotsAvailable("enp-1", ["2030-09-10T08:00:00.000Z"], 60)
		).resolves.toBeUndefined()
		expect(query).toHaveBeenCalledWith({
			requestBody: {
				timeMin: "2030-09-10T08:00:00.000Z",
				timeMax: "2030-09-10T09:00:00.000Z",
				items: [{ id: "primary" }],
			},
		})
	})

	it("always checks the primary calendar without listing calendars", async () => {
		const { service, query } = createService()
		service.connectionForUser.mockResolvedValue({
			id: "connection-1",
			selectedCalendarId: "secondary-calendar",
			status: "connected",
		})
		query.mockResolvedValue({ data: { calendars: { primary: { busy: [] } } } })

		await expect(
			service.assertSlotsAvailable("enp-1", ["2030-09-10T08:00:00.000Z"], 60)
		).resolves.toBeUndefined()
		expect(query).toHaveBeenCalledWith({
			requestBody: {
				timeMin: "2030-09-10T08:00:00.000Z",
				timeMax: "2030-09-10T09:00:00.000Z",
				items: [{ id: "primary" }],
			},
		})
	})
})
