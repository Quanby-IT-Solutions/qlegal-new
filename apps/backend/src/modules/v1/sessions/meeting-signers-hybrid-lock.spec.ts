import { db } from "@/common/database/database.client"

import { MeetingSignersService } from "./meeting-signers.service"

jest.mock("@/config/env.config", () => ({
	env: new Proxy({}, { get: () => undefined }),
	publicAppUrl: () => "http://localhost:3000",
}))
jest.mock("@/common/database/database.client", () => ({
	db: { update: jest.fn(), select: jest.fn() },
}))

const mockDb = db as unknown as { update: jest.Mock; select: jest.Mock }

describe("MeetingSignersService persistPlotCompleteAndNotify", () => {
	function setup(lockRows: Array<{ id: string }> = [{ id: "apt-1" }]) {
		const sets: Array<Record<string, unknown>> = []
		mockDb.update.mockReset()
		mockDb.select.mockReset()
		mockDb.select.mockReturnValue({
			from: () => ({
				where: () => ({
					limit: () =>
						Promise.resolve([
							{ documentPassword: "open-password", doconchainProjectUuid: "doc-uuid" },
						]),
				}),
			}),
		})
		mockDb.update.mockImplementation(() => ({
			set: (values: Record<string, unknown>) => {
				sets.push(values)
				const where = jest.fn().mockReturnValue(
					Object.assign(Promise.resolve(lockRows), {
						returning: jest.fn().mockResolvedValue(lockRows),
					})
				)
				return { where }
			},
		}))
		const service = Object.create(MeetingSignersService.prototype) as MeetingSignersService
		const sendLinks = jest.fn().mockResolvedValue(undefined)
		;(service as unknown as { quicksign: { sendHybridPlotCompleteLinks: jest.Mock } }).quicksign = {
			sendHybridPlotCompleteLinks: sendLinks,
		}
		;(service as unknown as { log: { error: jest.Mock } }).log = { error: jest.fn() }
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
		return { sets, emit, persist, sendLinks }
	}

	it("marks the project plotted and locks hybrid signer modes in the same call", async () => {
		const { sets, emit, persist, sendLinks } = setup()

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
		expect(sendLinks).toHaveBeenCalledWith("apt-1", "doc-1")
	})

	it("still sends hybrid IEN links for later documents after modes are already locked", async () => {
		const { persist, sendLinks } = setup([])

		await persist({ quicksignProjectId: "qs-2", appointmentId: "apt-2", documentId: "doc-2" })

		expect(sendLinks).toHaveBeenCalledWith("apt-2", "doc-2")
	})

	it("still completes plotting when sending the hybrid links fails", async () => {
		const { persist, emit, sendLinks } = setup()
		sendLinks.mockRejectedValue(new Error("smtp down"))

		await expect(
			persist({ quicksignProjectId: "qs-1", appointmentId: "apt-1", documentId: "doc-1" })
		).resolves.toEqual(expect.any(String))
		expect(emit).toHaveBeenCalled()
	})
})
