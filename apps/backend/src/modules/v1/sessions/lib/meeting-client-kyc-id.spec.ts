import { NotFoundException } from "@nestjs/common"

import type { MeetingClientKycId } from "@repo/contracts"

import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"

import {
	getMeetingClientKycIdForEnp,
	openMeetingClientKycImageForEnp,
} from "./meeting-client-kyc-id"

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
	clientProfiles: {
		userId: "clientProfiles.userId",
		governmentIdType: "clientProfiles.governmentIdType",
		latestHypervergeTxnId: "clientProfiles.latestHypervergeTxnId",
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
	meetingSignatureRequests: {
		signerUserId: "meetingSignatureRequests.signerUserId",
		signingOrder: "meetingSignatureRequests.signingOrder",
		appointmentId: "meetingSignatureRequests.appointmentId",
		documentFileObjectId: "meetingSignatureRequests.documentFileObjectId",
		signerRole: "meetingSignatureRequests.signerRole",
	},
	users: {
		id: "users.id",
		name: "users.name",
		email: "users.email",
		deletedAt: "users.deletedAt",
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
	asc: (c: unknown) => ({ asc: c }),
	sql: (strings: TemplateStringsArray, ...values: unknown[]) => ({ sql: strings, values }),
}))

jest.mock("@/modules/v1/quicksign/lib/review-file-signing-mode", () => ({
	reviewFileSigningDetailsForAppointmentFile: jest.fn().mockResolvedValue(null),
}))

jest.mock("@/modules/v1/secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn().mockResolvedValue(false),
}))

function mockSelectLimit(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const orderBy = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit, orderBy })
	const from = jest.fn().mockReturnValue({ where })
	selectMock.mockReturnValueOnce({ from })
	return { from, where, limit, orderBy }
}

/** Empty seated principals, so the preview stays on the booking client. */
function mockNoSeatedPrincipals() {
	mockSelectLimit([])
}

describe("getMeetingClientKycIdForEnp", () => {
	const files = {
		getSignedDownloadUrlById: jest.fn().mockResolvedValue({
			url: "https://signed.example/client-front.jpg",
			expiresInSeconds: 900,
		}),
	}

	beforeEach(() => {
		selectMock.mockReset()
		files.getSignedDownloadUrlById.mockClear()
		;(secretaryCanActForEnp as jest.Mock).mockResolvedValue(false)
	})

	it("rejects the client principal", async () => {
		mockSelectLimit([{ id: "apt_1", enpUserId: "enp_1", clientUserId: "client_1" }])

		await expect(
			getMeetingClientKycIdForEnp({
				ctx: { userId: "client_1" } as never,
				meetingId: "apt_1",
				documentId: "doc-1",
				files: files as never,
				clientDisplayName: "Jane Client",
			})
		).rejects.toMatchObject({ code: "FORBIDDEN" })
	})

	it("rejects unrelated guests", async () => {
		mockSelectLimit([{ id: "apt_1", enpUserId: "enp_1", clientUserId: "client_1" }])

		await expect(
			getMeetingClientKycIdForEnp({
				ctx: { userId: "guest_1" } as never,
				meetingId: "apt_1",
				documentId: "doc-1",
				files: files as never,
				clientDisplayName: "Jane Client",
			})
		).rejects.toMatchObject({ code: "FORBIDDEN" })
	})

	it("allows the appointment ENP and returns empty when client has no HyperVerge txn", async () => {
		mockSelectLimit([{ id: "apt_1", enpUserId: "enp_1", clientUserId: "client_1" }])
		mockNoSeatedPrincipals()
		mockSelectLimit([{ governmentIdType: "Philippine National ID", latestHypervergeTxnId: null }])

		const result: MeetingClientKycId = await getMeetingClientKycIdForEnp({
			ctx: { userId: "enp_1" } as never,
			meetingId: "apt_1",
			documentId: "doc-1",
			files: files as never,
			clientDisplayName: "Jane Client",
		})

		expect(result).toEqual({
			clientName: "Jane Client",
			governmentIdType: "Philippine National ID",
			front: null,
			back: null,
		})
	})

	it("allows a secretary acting for the ENP", async () => {
		;(secretaryCanActForEnp as jest.Mock).mockResolvedValue(true)
		mockSelectLimit([{ id: "apt_1", enpUserId: "enp_1", clientUserId: "client_1" }])
		mockNoSeatedPrincipals()
		mockSelectLimit([{ governmentIdType: null, latestHypervergeTxnId: null }])

		const result = await getMeetingClientKycIdForEnp({
			ctx: { userId: "sec_1" } as never,
			meetingId: "apt_1",
			documentId: "doc-1",
			files: files as never,
			clientDisplayName: "Jane Client",
		})

		expect(result.clientName).toBe("Jane Client")
		expect(secretaryCanActForEnp).toHaveBeenCalledWith("sec_1", "enp_1")
	})

	it("returns signed front image for the meeting ENP", async () => {
		mockSelectLimit([{ id: "apt_1", enpUserId: "enp_1", clientUserId: "client_1" }])
		mockNoSeatedPrincipals()
		mockSelectLimit([{ governmentIdType: "Driver's License", latestHypervergeTxnId: "txn_1" }])
		mockSelectLimit([
			{
				userId: "client_1",
				idImageFileId: "file_front",
				idImageBackFileId: null,
			},
		])
		mockSelectLimit([
			{
				id: "file_front",
				mime: "image/jpeg",
				purpose: "kyc_id",
				ownerUserId: "client_1",
			},
		])

		const result = await getMeetingClientKycIdForEnp({
			ctx: { userId: "enp_1" } as never,
			meetingId: "apt_1",
			documentId: "doc-1",
			files: files as never,
			clientDisplayName: "Jane Client",
		})

		expect(result.front).toEqual({
			fileObjectId: "file_front",
			contentType: "image/jpeg",
			url: "https://signed.example/client-front.jpg",
			expiresInSeconds: 900,
		})
		expect(result.back).toBeNull()
		expect(files.getSignedDownloadUrlById).toHaveBeenCalledWith("file_front", 900)
	})
})

describe("openMeetingClientKycImageForEnp", () => {
	const files = {
		getSignedDownloadUrlById: jest.fn().mockResolvedValue({
			url: "https://signed.example/client-front.jpg",
			expiresInSeconds: 900,
		}),
		openDownloadStreamById: jest.fn().mockResolvedValue({
			stream: { pipe: jest.fn() },
			contentType: "application/octet-stream",
			contentLength: 4,
		}),
	}

	beforeEach(() => {
		selectMock.mockReset()
		files.getSignedDownloadUrlById.mockClear()
		files.openDownloadStreamById.mockClear()
		files.openDownloadStreamById.mockResolvedValue({
			stream: { pipe: jest.fn() },
			contentType: "application/octet-stream",
			contentLength: 4,
		})
		;(secretaryCanActForEnp as jest.Mock).mockResolvedValue(false)
	})

	function mockFrontImageRows() {
		mockSelectLimit([{ id: "apt_1", enpUserId: "enp_1", clientUserId: "client_1" }])
		mockNoSeatedPrincipals()
		mockSelectLimit([{ governmentIdType: "Philippine Passport", latestHypervergeTxnId: "txn_1" }])
		mockSelectLimit([
			{
				userId: "client_1",
				idImageFileId: "file_front",
				idImageBackFileId: null,
			},
		])
		mockSelectLimit([
			{
				id: "file_front",
				mime: "image/jpeg",
				purpose: "kyc_id",
				ownerUserId: "client_1",
			},
		])
	}

	it("does not open storage for a non-party", async () => {
		mockSelectLimit([{ id: "apt_1", enpUserId: "enp_1", clientUserId: "client_1" }])

		await expect(
			openMeetingClientKycImageForEnp({
				ctx: { userId: "guest_1" } as never,
				meetingId: "apt_1",
				documentId: "doc-1",
				files: files as never,
				side: "front",
			})
		).rejects.toMatchObject({ code: "FORBIDDEN" })

		expect(files.openDownloadStreamById).not.toHaveBeenCalled()
	})

	it("streams the front image for the meeting ENP", async () => {
		mockFrontImageRows()

		const opened = await openMeetingClientKycImageForEnp({
			ctx: { userId: "enp_1" } as never,
			meetingId: "apt_1",
			documentId: "doc-1",
			files: files as never,
			side: "front",
		})

		expect(files.openDownloadStreamById).toHaveBeenCalledWith("file_front")
		expect(opened.contentType).toBe("image/jpeg")
	})

	it("hides a missing storage object", async () => {
		mockFrontImageRows()
		files.openDownloadStreamById.mockRejectedValue(new NotFoundException())

		await expect(
			openMeetingClientKycImageForEnp({
				ctx: { userId: "enp_1" } as never,
				meetingId: "apt_1",
				documentId: "doc-1",
				files: files as never,
				side: "front",
			})
		).rejects.toMatchObject({
			code: "NOT_FOUND",
			message: "Could not load the government ID.",
		})
	})
})
