import { db } from "@/common/database/database.client"

import {
	isIenQuicksignWitness,
	isIenQuicksignWitnessOnAppointment,
} from "./is-ien-quicksign-witness"

jest.mock("@repo/db/schema", () => ({
	appointments: {
		id: "appointments.id",
		kind: "appointments.kind",
		sessionMode: "appointments.sessionMode",
	},
	meetingSignatureRequests: {
		id: "meetingSignatureRequests.id",
		appointmentId: "meetingSignatureRequests.appointmentId",
		signerUserId: "meetingSignatureRequests.signerUserId",
		signerRole: "meetingSignatureRequests.signerRole",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

function mockSelectLimit(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValueOnce({ from })
}

describe("isIenQuicksignWitness", () => {
	beforeEach(() => {
		;(db.select as jest.Mock).mockReset()
	})

	it("returns false when the appointment is not in-person QuickSign", async () => {
		mockSelectLimit([{ kind: "quicksign", sessionMode: "remote" }])

		await expect(isIenQuicksignWitness("apt-1", "witness-1")).resolves.toBe(false)
		expect(db.select).toHaveBeenCalledTimes(1)
	})

	it("returns true for an assigned IEN witness", async () => {
		mockSelectLimit([{ kind: "quicksign", sessionMode: "in_person" }])
		mockSelectLimit([{ id: "msr-1" }])

		await expect(isIenQuicksignWitness("apt-1", "witness-1")).resolves.toBe(true)
	})

	it("returns false when the user is not an assigned witness", async () => {
		mockSelectLimit([{ kind: "quicksign", sessionMode: "in_person" }])
		mockSelectLimit([])

		await expect(isIenQuicksignWitness("apt-1", "stranger")).resolves.toBe(false)
	})
})

describe("isIenQuicksignWitnessOnAppointment", () => {
	beforeEach(() => {
		;(db.select as jest.Mock).mockReset()
	})

	it("skips the DB when the appointment is not IEN QuickSign", async () => {
		await expect(
			isIenQuicksignWitnessOnAppointment(
				{ id: "apt-1", kind: "standard", sessionMode: "in_person" },
				"witness-1"
			)
		).resolves.toBe(false)
		expect(db.select).not.toHaveBeenCalled()
	})

	it("returns true when the loaded appointment has an assigned witness row", async () => {
		mockSelectLimit([{ id: "msr-1" }])

		await expect(
			isIenQuicksignWitnessOnAppointment(
				{ id: "apt-1", kind: "quicksign", sessionMode: "in_person" },
				"witness-1"
			)
		).resolves.toBe(true)
	})
})
