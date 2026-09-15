import { db } from "@/common/database/database.client"

import { completePreSignedDocumentSigning } from "./complete-pre-signed-document-signing"

const meetingSignatureRequests = { status: "meetingSignatureRequests.status" }
const quicksignSigners = {
	signedAt: "quicksignSigners.signedAt",
	projectId: "quicksignSigners.projectId",
}
const quicksignProjects = { status: "quicksignProjects.status", id: "quicksignProjects.id" }

jest.mock("@repo/db/schema", () => ({
	meetingSignatureRequests: {
		appointmentId: "meetingSignatureRequests.appointmentId",
		documentFileObjectId: "meetingSignatureRequests.documentFileObjectId",
		status: "meetingSignatureRequests.status",
	},
	quicksignSigners: {
		projectId: "quicksignSigners.projectId",
		signedAt: "quicksignSigners.signedAt",
	},
	quicksignProjects: {
		id: "quicksignProjects.id",
		status: "quicksignProjects.status",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		update: jest.fn(),
	},
}))

jest.mock("drizzle-orm", () => ({
	and: (...args: unknown[]) => ({ and: args }),
	eq: (a: unknown, b: unknown) => ({ eq: [a, b] }),
	isNull: (a: unknown) => ({ isNull: a }),
	ne: (a: unknown, b: unknown) => ({ ne: [a, b] }),
}))

describe("completePreSignedDocumentSigning", () => {
	const updateMock = db.update as jest.Mock
	const whereMock = jest.fn().mockResolvedValue(undefined)
	const setMock = jest.fn().mockReturnValue({ where: whereMock })

	beforeEach(() => {
		jest.clearAllMocks()
		updateMock.mockReturnValue({ set: setMock })
	})

	it("issues three conditional updates (skip already-signed / completed rows)", async () => {
		await completePreSignedDocumentSigning({
			projectId: "qs-1",
			appointmentId: "apt-1",
			documentFileId: "file-1",
		})

		expect(updateMock).toHaveBeenCalledTimes(3)
		expect(setMock).toHaveBeenCalledTimes(3)
		expect(whereMock).toHaveBeenCalledTimes(3)
		void meetingSignatureRequests
		void quicksignSigners
		void quicksignProjects
	})
})
