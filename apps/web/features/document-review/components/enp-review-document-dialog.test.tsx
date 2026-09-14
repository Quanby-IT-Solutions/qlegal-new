"use client"

import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EnpReviewDocumentDialog } from "./enp-review-document-dialog"

const { fetchReviewFileBlob, downloadReviewFile, useDocumentReviewClientKycIdQuery } = vi.hoisted(
	() => ({
		fetchReviewFileBlob: vi.fn(),
		downloadReviewFile: vi.fn(),
		useDocumentReviewClientKycIdQuery: vi.fn(),
	})
)

vi.mock("../lib/review-file-actions", () => ({
	fetchReviewFileBlob,
	downloadReviewFile,
}))

vi.mock("../api/document-review.hooks", () => ({
	useDocumentReviewClientKycIdQuery,
}))

describe("EnpReviewDocumentDialog", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		fetchReviewFileBlob.mockResolvedValue(new Blob(["%PDF"], { type: "application/pdf" }))
		downloadReviewFile.mockResolvedValue(undefined)
		useDocumentReviewClientKycIdQuery.mockReturnValue({
			data: {
				clientName: "Maya Cruz",
				governmentIdType: "Philippine National ID",
				front: {
					fileObjectId: "f1",
					contentType: "image/jpeg",
					url: "https://cdn.example.com/front.jpg",
					expiresInSeconds: 900,
				},
				back: null,
			},
			isLoading: false,
			isError: false,
		})
		vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-pdf")
		vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined)
		vi.spyOn(window, "open").mockImplementation(() => null)
	})

	it("opens an in-app dialog with PDF iframe and KYC panel (no window.open)", async () => {
		const user = userEvent.setup()

		render(
			<EnpReviewDocumentDialog
				open
				onOpenChange={vi.fn()}
				reviewRequestId="rev_1"
				clientName="Maya Cruz"
				target={{ fileObjectId: "file_1", displayName: "Affidavit.pdf" }}
				showClientKyc
			/>
		)

		expect(window.open).not.toHaveBeenCalled()
		expect(screen.getByRole("heading", { name: "Affidavit.pdf" })).toBeVisible()

		await waitFor(() => {
			expect(screen.getByTitle("Document preview: Affidavit.pdf")).toHaveAttribute(
				"src",
				"blob:mock-pdf"
			)
		})

		expect(screen.getByText("Maya Cruz")).toBeVisible()
		expect(screen.getByText("Philippine National ID")).toBeVisible()
		expect(screen.getByAltText("Maya Cruz government ID front")).toHaveAttribute(
			"src",
			"https://cdn.example.com/front.jpg"
		)

		await user.click(screen.getByRole("button", { name: "Download PDF" }))
		expect(downloadReviewFile).toHaveBeenCalledWith("file_1", "Affidavit.pdf")
	})

	it("shows an empty KYC state when no images are on file", async () => {
		useDocumentReviewClientKycIdQuery.mockReturnValue({
			data: {
				clientName: "Maya Cruz",
				governmentIdType: null,
				front: null,
				back: null,
			},
			isLoading: false,
			isError: false,
		})

		render(
			<EnpReviewDocumentDialog
				open
				onOpenChange={vi.fn()}
				reviewRequestId="rev_1"
				clientName="Maya Cruz"
				target={{ fileObjectId: "file_1", displayName: "Deed.pdf" }}
				showClientKyc
			/>
		)

		await waitFor(() => {
			expect(screen.getByText(/No KYC ID image is on file/i)).toBeVisible()
		})
	})
})
