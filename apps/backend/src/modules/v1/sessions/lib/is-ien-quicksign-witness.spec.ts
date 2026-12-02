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
		sessionSignerSlots: "appointments.sessionSignerSlots",
		scheduledAt: "appointments.scheduledAt",
	},
	meetingSignatureRequests: {
		id: "meetingSignatureRequests.id",
		appointmentId: "meetingSignatureRequests.appointmentId",
		documentFileObjectId: "meetingSignatureRequests.documentFileObjectId",
		signerUserId: "meetingSignatureRequests.signerUserId",
		signerRole: "meetingSignatureRequests.signerRole",
		signingOrder: "meetingSignatureRequests.signingOrder",
	},
	quicksignProjects: {
		id: "quicksignProjects.id",
		appointmentId: "quicksignProjects.appointmentId",
		documentFileObjectId: "quicksignProjects.documentFileObjectId",
	},
	quicksignSigners: {
		id: "quicksignSigners.id",
		projectId: "quicksignSigners.projectId",
		role: "quicksignSigners.role",
		email: "quicksignSigners.email",
	},
	sessionRoomGuestInvites: {
		id: "sessionRoomGuestInvites.id",
		sessionRoomId: "sessionRoomGuestInvites.sessionRoomId",
		appearanceMode: "sessionRoomGuestInvites.appearanceMode",
		inviteeUserId: "sessionRoomGuestInvites.inviteeUserId",
		inviteeEmail: "sessionRoomGuestInvites.inviteeEmail",
	},
	sessionRooms: {
		id: "sessionRooms.id",
		appointmentId: "sessionRooms.appointmentId",
	},
	users: {
		id: "users.id",
		email: "users.email",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
	},
}))

jest.mock("@/common/signing/default-signing-provider", () => ({
	defaultSigningProviderForNewProjects: jest.fn().mockReturnValue(null),
}))

function mockSelectChain(rows: unknown[], opts?: { thenableWhere?: boolean }) {
	const limit = jest.fn().mockResolvedValue(rows)
	const orderBy = jest.fn().mockReturnValue({ limit })
	const whereResult =
		opts?.thenableWhere === true
			? Object.assign(Promise.resolve(rows), { limit, orderBy })
			: { limit, orderBy }
	const where = jest.fn().mockReturnValue(whereResult)
	const innerJoin = jest.fn().mockReturnValue({ where })
	const from = jest.fn().mockReturnValue({ where, innerJoin })
	;(db.select as jest.Mock).mockReturnValueOnce({ from })
}

describe("isIenQuicksignWitness", () => {
	beforeEach(() => {
		;(db.select as jest.Mock).mockReset()
		;(db.insert as jest.Mock).mockReset()
	})

	it("returns false when the appointment is not in-person QuickSign", async () => {
		mockSelectChain([{ kind: "quicksign", sessionMode: "remote" }])

		await expect(isIenQuicksignWitness("apt-1", "witness-1")).resolves.toBe(false)
		expect(db.select).toHaveBeenCalledTimes(1)
	})

	it("returns true for an assigned IEN witness", async () => {
		mockSelectChain([{ kind: "quicksign", sessionMode: "in_person" }])
		mockSelectChain([{ id: "msr-1" }])

		await expect(isIenQuicksignWitness("apt-1", "witness-1")).resolves.toBe(true)
	})

	it("returns false when the user is not an assigned witness", async () => {
		mockSelectChain([{ kind: "quicksign", sessionMode: "in_person" }])
		mockSelectChain([])
		mockSelectChain([{ email: "stranger@example.com" }])
		mockSelectChain([], { thenableWhere: true })

		await expect(isIenQuicksignWitness("apt-1", "stranger")).resolves.toBe(false)
	})
})

describe("isIenQuicksignWitnessOnAppointment", () => {
	beforeEach(() => {
		;(db.select as jest.Mock).mockReset()
		;(db.insert as jest.Mock).mockReset()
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

	it("checks witness rows on hybrid appointments created from uploads", async () => {
		mockSelectChain([{ id: "msr-1" }])

		await expect(
			isIenQuicksignWitnessOnAppointment(
				{ id: "apt-1", kind: "standard", sessionMode: "hybrid" },
				"witness-1"
			)
		).resolves.toBe(true)
	})

	it("grants an in-person hybrid invitee access before any signer row exists", async () => {
		mockSelectChain([]) // no in-person MSR yet
		mockSelectChain([{ email: "witness@example.com" }]) // loadUserEmail
		mockSelectChain([{ id: "invite-1" }]) // in-person hybrid invite

		await expect(
			isIenQuicksignWitnessOnAppointment(
				{ id: "apt-1", kind: "standard", sessionMode: "hybrid" },
				"witness-1"
			)
		).resolves.toBe(true)
	})

	it("does not grant hybrid access to a guest without an in-person invite", async () => {
		mockSelectChain([]) // no in-person MSR
		mockSelectChain([{ email: "remote@example.com" }]) // loadUserEmail
		mockSelectChain([]) // no in-person invite (remote guests use the meeting link)

		await expect(
			isIenQuicksignWitnessOnAppointment(
				{ id: "apt-1", kind: "standard", sessionMode: "hybrid" },
				"remote-1"
			)
		).resolves.toBe(false)
	})

	it("returns true when the loaded appointment has an assigned witness row", async () => {
		mockSelectChain([{ id: "msr-1" }])

		await expect(
			isIenQuicksignWitnessOnAppointment(
				{ id: "apt-1", kind: "quicksign", sessionMode: "in_person" },
				"witness-1"
			)
		).resolves.toBe(true)
	})

	it("links MSR and returns true when email matches a project witness signer", async () => {
		mockSelectChain([]) // no MSR yet
		mockSelectChain([{ email: "witness@example.com" }]) // loadUserEmail for project check
		mockSelectChain([{ id: "qs-signer-1" }], { thenableWhere: true }) // project email match
		// linkIenWitnessMeetingSignatureRequestsIfNeeded:
		mockSelectChain([{ email: "witness@example.com" }])
		mockSelectChain([{ documentFileObjectId: "file-1" }], { thenableWhere: true })
		mockSelectChain([{ scheduledAt: null }])
		mockSelectChain([]) // existing MSR for doc
		mockSelectChain([{ signingOrder: 2 }]) // max order
		const onConflictDoNothing = jest.fn().mockResolvedValue(undefined)
		const values = jest.fn().mockReturnValue({ onConflictDoNothing })
		;(db.insert as jest.Mock).mockReturnValueOnce({ values })
		mockSelectChain([{ id: "msr-new" }]) // isAssignedWitness after link

		await expect(
			isIenQuicksignWitnessOnAppointment(
				{ id: "apt-1", kind: "quicksign", sessionMode: "in_person" },
				"witness-1"
			)
		).resolves.toBe(true)
		expect(db.insert).toHaveBeenCalled()
	})
})
