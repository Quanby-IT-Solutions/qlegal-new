import { pairReviewFilesWithAppointmentDocuments } from "./pair-review-files-with-appointment-documents"

describe("pairReviewFilesWithAppointmentDocuments", () => {
	it("pairs by sha256 even when list orders are reversed", () => {
		const shaByFileId = new Map([
			["review-presigned", "aaa"],
			["review-live", "bbb"],
			["shell-live", "bbb"],
			["shell-presigned", "aaa"],
		])

		const paired = pairReviewFilesWithAppointmentDocuments({
			reviewFiles: [
				{
					fileObjectId: "review-presigned",
					displayName: "affidavit.pdf",
					signingMode: "pre_signed",
				},
				{ fileObjectId: "review-live", displayName: "unsigned.pdf", signingMode: "live" },
			],
			appointmentDocs: [
				{ fileObjectId: "shell-live", displayName: "unsigned.pdf" },
				{ fileObjectId: "shell-presigned", displayName: "affidavit.pdf" },
			],
			shaByFileId,
		})

		expect(paired.map(row => [row.review.fileObjectId, row.appointmentDoc?.fileObjectId])).toEqual([
			["review-presigned", "shell-presigned"],
			["review-live", "shell-live"],
		])
	})

	it("falls back to displayName when sha is missing", () => {
		const paired = pairReviewFilesWithAppointmentDocuments({
			reviewFiles: [
				{ fileObjectId: "r1", displayName: "B.pdf" },
				{ fileObjectId: "r2", displayName: "A.pdf" },
			],
			appointmentDocs: [
				{ fileObjectId: "d1", displayName: "A.pdf" },
				{ fileObjectId: "d2", displayName: "B.pdf" },
			],
			shaByFileId: new Map(),
		})

		expect(paired.map(row => row.appointmentDoc?.fileObjectId)).toEqual(["d2", "d1"])
	})

	it("falls back to leftover position when sha and names cannot match", () => {
		const paired = pairReviewFilesWithAppointmentDocuments({
			reviewFiles: [{ fileObjectId: "r1" }, { fileObjectId: "r2" }],
			appointmentDocs: [{ fileObjectId: "d1" }, { fileObjectId: "d2" }],
			shaByFileId: new Map(),
		})

		expect(paired.map(row => row.appointmentDoc?.fileObjectId)).toEqual(["d1", "d2"])
	})
})
