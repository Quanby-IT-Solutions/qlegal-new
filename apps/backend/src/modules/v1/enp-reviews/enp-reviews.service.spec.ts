import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	NotFoundException,
} from "@nestjs/common"

import { db } from "@/common/database/database.client"

import { EnpReviewsService } from "./enp-reviews.service"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), insert: jest.fn() },
}))

const mockDb = db as unknown as { select: jest.Mock; insert: jest.Mock }

const endedAppointment = {
	id: "apt-1",
	clientUserId: "client-1",
	enpUserId: "enp-1",
	status: "ended",
	kind: "standard",
	parentAppointmentId: null,
	appointmentPurpose: "consultation",
	sessionMode: "remote",
}

function mockAppointmentLookup(row: typeof endedAppointment | undefined) {
	mockDb.select.mockReturnValue({
		from: () => ({ where: () => ({ limit: async () => (row ? [row] : []) }) }),
	})
}

function mockInsert(result: () => Promise<unknown[]>) {
	const values = jest.fn().mockReturnValue({ returning: result })
	mockDb.insert.mockReturnValue({ values })
	return values
}

describe("EnpReviewsService.submit", () => {
	const service = new EnpReviewsService()

	beforeEach(() => jest.clearAllMocks())

	it("404s when the appointment does not exist", async () => {
		mockAppointmentLookup(undefined)
		await expect(service.submit("client-1", { appointmentId: "apt-1", rating: 5 })).rejects.toThrow(
			NotFoundException
		)
	})

	it("403s when the caller is not the booking client", async () => {
		mockAppointmentLookup(endedAppointment)
		await expect(
			service.submit("someone-else", { appointmentId: "apt-1", rating: 5 })
		).rejects.toThrow(ForbiddenException)
		expect(mockDb.insert).not.toHaveBeenCalled()
	})

	it("400s when the session has not ended", async () => {
		mockAppointmentLookup({ ...endedAppointment, status: "in_session" })
		await expect(service.submit("client-1", { appointmentId: "apt-1", rating: 5 })).rejects.toThrow(
			BadRequestException
		)
	})

	it("409s when the client already rated this appointment", async () => {
		mockAppointmentLookup(endedAppointment)
		mockInsert(async () => {
			throw Object.assign(new Error("duplicate key"), { code: "23505" })
		})
		await expect(service.submit("client-1", { appointmentId: "apt-1", rating: 4 })).rejects.toThrow(
			ConflictException
		)
	})

	it("stores the review with snapshots of purpose and session mode", async () => {
		mockAppointmentLookup(endedAppointment)
		const createdAt = new Date("2026-10-01T00:00:00.000Z")
		const values = mockInsert(async () => [
			{
				id: "rev-1",
				appointmentId: "apt-1",
				enpUserId: "enp-1",
				clientUserId: "client-1",
				rating: 4,
				comment: "Very clear",
				appointmentPurpose: "consultation",
				sessionMode: "remote",
				createdAt,
				updatedAt: createdAt,
			},
		])

		const review = await service.submit("client-1", {
			appointmentId: "apt-1",
			rating: 4,
			comment: "  Very clear  ",
		})

		expect(values).toHaveBeenCalledWith({
			appointmentId: "apt-1",
			enpUserId: "enp-1",
			clientUserId: "client-1",
			rating: 4,
			comment: "Very clear",
			appointmentPurpose: "consultation",
			sessionMode: "remote",
		})
		expect(review).toEqual({
			id: "rev-1",
			appointmentId: "apt-1",
			enpUserId: "enp-1",
			rating: 4,
			comment: "Very clear",
			appointmentPurpose: "consultation",
			sessionMode: "remote",
			createdAt: "2026-10-01T00:00:00.000Z",
		})
	})
})
