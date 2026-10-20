import type { MeetingEnpKycId } from "@repo/contracts"

import {
	getMeetingEnpKycIdForParticipant,
	openMeetingEnpKycImageForParticipant,
} from "./meeting-enp-kyc-id"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		readonly code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? "ORPCError")
			this.code = code
		}
	},
}))

jest.mock("@repo/db/schema", () => ({
	appointments: {
		id: "appointments.id",
		enpUserId: "appointments.enpUserId",
		clientUserId: "appointments.clientUserId",
	},
	enpProfiles: {
		userId: "enpProfiles.userId",
		governmentIdType: "enpProfiles.governmentIdType",
		latestHypervergeTxnId: "enpProfiles.latestHypervergeTxnId",
	},
	hypervergeTransactions: {
		id: "hypervergeTransactions.id",
		userId: "hypervergeTransactions.userId",
		status: "hypervergeTransactions.status",
		deletedAt: "hypervergeTransactions.deletedAt",
		idImageFileId: "hypervergeTransactions.idImageFileId",
		idImageBackFileId: "hypervergeTransactions.idImageBackFileId",
	},
	fileObjects: {
		id: "fileObjects.id",
		mime: "fileObjects.mime",
		purpose: "fileObjects.purpose",
		ownerUserId: "fileObjects.ownerUserId",
		deletedAt: "fileObjects.deletedAt",
	},
	sessionRooms: { id: "sessionRooms.id", appointmentId: "sessionRooms.appointmentId" },
	sessionRoomGuests: {
		userId: "sessionRoomGuests.userId",
		sessionRoomId: "sessionRoomGuests.sessionRoomId",
	},
}))

const selectMock = jest.fn()

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: (...args: unknown[]) => selectMock(...args),
	},
}))

jest.mock("drizzle-orm", () => ({
	and: (...args: unknown[]) => ({ and: args }),
	eq: (a: unknown, b: unknown) => ({ eq: [a, b] }),
	isNull: (c: unknown) => ({ isNull: c }),
}))

jest.mock("@/modules/v1/secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn().mockResolvedValue(false),
}))

function mockSelectLimit(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	selectMock.mockReturnValueOnce({ from })
	return { from, where, limit }
}

describe("getMeetingEnpKycIdForParticipant", () => {
	const files = {
		getSignedDownloadUrlById: jest.fn().mockResolvedValue({
			url: "https://signed.example/front.jpg",
			expiresInSeconds: 900,
		}),
	}

	beforeEach(() => {
		selectMock.mockReset()
		files.getSignedDownloadUrlById.mockClear()
	})

	it("rejects outsiders", async () => {
		mockSelectLimit([{ id: "apt_1", enpUserId: "enp_1", clientUserId: "client_1" }])
		mockSelectLimit([])

		await expect(
			getMeetingEnpKycIdForParticipant({
				ctx: { userId: "stranger" } as never,
				meetingId: "apt_1",
				files: files as never,
				enpDisplayName: "Atty. Reyes",
			})
		).rejects.toMatchObject({ code: "FORBIDDEN" })
	})

	it("returns empty payload when ENP has no HyperVerge txn", async () => {
		mockSelectLimit([{ id: "apt_1", enpUserId: "enp_1", clientUserId: "client_1" }])
		mockSelectLimit([{ governmentIdType: "Philippine National ID", latestHypervergeTxnId: null }])

		const result: MeetingEnpKycId = await getMeetingEnpKycIdForParticipant({
			ctx: { userId: "client_1" } as never,
			meetingId: "apt_1",
			files: files as never,
			enpDisplayName: "Atty. Reyes Santos",
		})

		expect(result).toEqual({
			enpName: "Atty. Reyes Santos",
			governmentIdType: "Philippine National ID",
			front: null,
			back: null,
		})
	})

	it("returns signed front image for a meeting client", async () => {
		mockSelectLimit([{ id: "apt_1", enpUserId: "enp_1", clientUserId: "client_1" }])
		mockSelectLimit([{ governmentIdType: "Driver's License", latestHypervergeTxnId: "txn_1" }])
		mockSelectLimit([
			{
				userId: "enp_1",
				idImageFileId: "file_front",
				idImageBackFileId: null,
			},
		])
		mockSelectLimit([
			{
				id: "file_front",
				mime: "image/jpeg",
				purpose: "kyc_id",
				ownerUserId: "enp_1",
			},
		])

		const result = await getMeetingEnpKycIdForParticipant({
			ctx: { userId: "client_1" } as never,
			meetingId: "apt_1",
			files: files as never,
			enpDisplayName: "Reyes Santos",
		})

		expect(result.front).toEqual({
			fileObjectId: "file_front",
			contentType: "image/jpeg",
			url: "https://signed.example/front.jpg",
			expiresInSeconds: 900,
		})
		expect(result.back).toBeNull()
		expect(files.getSignedDownloadUrlById).toHaveBeenCalledWith("file_front", 900)
	})
})

describe("openMeetingEnpKycImageForParticipant", () => {
	const files = {
		getSignedDownloadUrlById: jest.fn().mockResolvedValue({
			url: "https://signed.example/front.jpg",
			expiresInSeconds: 900,
		}),
		openDownloadStreamById: jest.fn(),
	}

	beforeEach(() => {
		selectMock.mockReset()
		files.openDownloadStreamById.mockReset()
	})

	it("does not open storage for a non-party", async () => {
		mockSelectLimit([{ id: "apt_1", enpUserId: "enp_1", clientUserId: "client_1" }])
		mockSelectLimit([])

		await expect(
			openMeetingEnpKycImageForParticipant({
				ctx: { userId: "stranger" } as never,
				meetingId: "apt_1",
				files: files as never,
				side: "front",
			})
		).rejects.toMatchObject({ code: "FORBIDDEN" })

		expect(files.openDownloadStreamById).not.toHaveBeenCalled()
	})
})
