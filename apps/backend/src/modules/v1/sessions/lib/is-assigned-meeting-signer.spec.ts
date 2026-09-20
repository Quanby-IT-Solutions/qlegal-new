import { db } from "@/common/database/database.client"

import {
	isAssignedMeetingSignerOnAppointment,
	isMeetingSigningParticipant,
} from "./is-assigned-meeting-signer"
import { isIenQuicksignWitnessOnAppointment } from "./is-ien-quicksign-witness"

jest.mock("@repo/db/schema", () => ({
	meetingSignatureRequests: {
		id: "meetingSignatureRequests.id",
		appointmentId: "meetingSignatureRequests.appointmentId",
		signerUserId: "meetingSignatureRequests.signerUserId",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

jest.mock("./is-ien-quicksign-witness", () => ({
	isIenQuicksignWitnessOnAppointment: jest.fn(),
}))

function mockSelectLimit(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValueOnce({ from })
}

describe("isAssignedMeetingSignerOnAppointment", () => {
	beforeEach(() => {
		;(db.select as jest.Mock).mockReset()
	})

	it("returns true when an MSR row exists for the user", async () => {
		mockSelectLimit([{ id: "msr-1" }])
		await expect(isAssignedMeetingSignerOnAppointment("apt-1", "user-1")).resolves.toBe(true)
	})

	it("returns false when no MSR row exists", async () => {
		mockSelectLimit([])
		await expect(isAssignedMeetingSignerOnAppointment("apt-1", "user-1")).resolves.toBe(false)
	})
})

describe("isMeetingSigningParticipant", () => {
	const apt = { id: "apt-1", kind: "quicksign" as const, sessionMode: "in_person" as const }

	beforeEach(() => {
		;(db.select as jest.Mock).mockReset()
		;(isIenQuicksignWitnessOnAppointment as jest.Mock).mockReset()
	})

	it("returns true for an IEN witness without querying MSR again", async () => {
		;(isIenQuicksignWitnessOnAppointment as jest.Mock).mockResolvedValue(true)

		await expect(isMeetingSigningParticipant(apt, "witness-1")).resolves.toBe(true)
		expect(db.select).not.toHaveBeenCalled()
	})

	it("returns true when the user has any MSR assignment", async () => {
		;(isIenQuicksignWitnessOnAppointment as jest.Mock).mockResolvedValue(false)
		mockSelectLimit([{ id: "msr-1" }])

		await expect(isMeetingSigningParticipant(apt, "principal-2")).resolves.toBe(true)
	})

	it("returns false for strangers", async () => {
		;(isIenQuicksignWitnessOnAppointment as jest.Mock).mockResolvedValue(false)
		mockSelectLimit([])

		await expect(isMeetingSigningParticipant(apt, "stranger")).resolves.toBe(false)
	})
})
