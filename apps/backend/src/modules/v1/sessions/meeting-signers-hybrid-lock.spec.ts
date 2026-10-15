import { db } from "@/common/database/database.client"

import { MeetingSignersService } from "./meeting-signers.service"

jest.mock("@/config/env.config", () => ({
	env: new Proxy({}, { get: () => undefined }),
	publicAppUrl: () => "http://localhost:3000",
}))
jest.mock("@/common/database/database.client", () => ({ db: { update: jest.fn() } }))

const mockDb = db as unknown as { update: jest.Mock }

describe("MeetingSignersService persistPlotCompleteAndNotify", () => {
	function setup() {
		const sets: Array<Record<string, unknown>> = []
		mockDb.update.mockReset()
		mockDb.update.mockImplementation(() => ({
			set: (values: Record<string, unknown>) => {
				sets.push(values)
				return { where: jest.fn().mockResolvedValue(undefined) }
			},
		}))
		const service = Object.create(MeetingSignersService.prototype) as MeetingSignersService
		const emit = jest.fn().mockResolvedValue(undefined)
		;(service as unknown as { emitMeetingSigningUpdated: jest.Mock }).emitMeetingSigningUpdated =
			emit
		const persist = (
			service as unknown as {
				persistPlotCompleteAndNotify: (args: {
					quicksignProjectId: string
					appointmentId: string
					documentId: string
				}) => Promise<string>
			}
		).persistPlotCompleteAndNotify.bind(service)
		return { sets, emit, persist }
	}

	it("marks the project plotted and locks hybrid signer modes in the same call", async () => {
		const { sets, emit, persist } = setup()

		const iso = await persist({
			quicksignProjectId: "qs-1",
			appointmentId: "apt-1",
			documentId: "doc-1",
		})

		expect(mockDb.update).toHaveBeenCalledTimes(2)
		expect(sets[0]).toMatchObject({ status: "pending_signatures" })
		expect(sets[0]?.plotCompletedAt).toBeInstanceOf(Date)
		expect(sets[1]?.hybridSignersLockedAt).toBeInstanceOf(Date)
		expect((sets[1]?.hybridSignersLockedAt as Date).toISOString()).toBe(iso)
		expect(emit).toHaveBeenCalledWith("apt-1", "doc-1")
	})
})
