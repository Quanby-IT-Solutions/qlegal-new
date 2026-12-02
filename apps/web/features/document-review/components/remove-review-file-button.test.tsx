import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
	CLIENT_REMOVE_REVIEW_FILE_REASON,
	clientCanRemoveReviewFiles,
	LAST_REVIEW_FILE_REMOVE_HINT,
	RemoveReviewFileButton,
} from "./remove-review-file-button"

const mocks = vi.hoisted(() => ({ mutateAsync: vi.fn(async () => ({})) }))

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("../api/document-review.hooks", () => ({
	useRemoveDocumentReviewFileMutation: () => ({
		mutateAsync: mocks.mutateAsync,
		isPending: false,
	}),
}))

const twoFiles = [
	{ fileObjectId: "file-a", removedReason: null },
	{ fileObjectId: "file-b", removedReason: null },
] as never

describe("clientCanRemoveReviewFiles", () => {
	it("matches the Replace window: client only, before the quote, never a CTC", () => {
		expect(clientCanRemoveReviewFiles({ status: "open" }, false)).toBe(true)
		expect(clientCanRemoveReviewFiles({ status: "pending" }, false)).toBe(true)
		expect(clientCanRemoveReviewFiles({ status: "quote_sent" }, false)).toBe(false)
		expect(clientCanRemoveReviewFiles({ status: "approved" }, false)).toBe(false)
		expect(clientCanRemoveReviewFiles({ status: "pending" }, true)).toBe(false)
		expect(
			clientCanRemoveReviewFiles({ status: "pending", ctc: { stage: "x" } as never }, false)
		).toBe(false)
	})
})

describe("RemoveReviewFileButton", () => {
	beforeEach(() => {
		mocks.mutateAsync.mockClear()
	})

	it("confirms first, then removes with the audit reason", async () => {
		render(
			<RemoveReviewFileButton
				request={{ id: "rev-1", files: twoFiles }}
				fileObjectId="file-a"
				displayName="Deed.pdf"
			/>
		)
		fireEvent.click(screen.getByRole("button", { name: "Remove Deed.pdf" }))
		expect(mocks.mutateAsync).not.toHaveBeenCalled()
		expect(await screen.findByText("Remove this document?")).toBeTruthy()

		fireEvent.click(screen.getByRole("button", { name: "Remove document" }))
		await waitFor(() =>
			expect(mocks.mutateAsync).toHaveBeenCalledWith({
				id: "rev-1",
				fileObjectId: "file-a",
				reason: CLIENT_REMOVE_REVIEW_FILE_REASON,
			})
		)
		expect(toast.success).toHaveBeenCalledWith("Removed Deed.pdf")
	})

	it("cancelling the confirmation removes nothing", async () => {
		render(
			<RemoveReviewFileButton
				request={{ id: "rev-1", files: twoFiles }}
				fileObjectId="file-a"
				displayName="Deed.pdf"
			/>
		)
		fireEvent.click(screen.getByRole("button", { name: "Remove Deed.pdf" }))
		fireEvent.click(await screen.findByRole("button", { name: "Cancel" }))
		expect(mocks.mutateAsync).not.toHaveBeenCalled()
	})

	it("is disabled on the only remaining document and points to Replace or cancel", () => {
		render(
			<RemoveReviewFileButton
				request={{
					id: "rev-1",
					files: [
						{ fileObjectId: "file-a", removedReason: null },
						{
							fileObjectId: "file-b",
							removedReason: "Client removed this document before the quote.",
						},
					] as never,
				}}
				fileObjectId="file-a"
				displayName="Deed.pdf"
			/>
		)
		const button = screen.getByRole("button", { name: "Remove Deed.pdf" }) as HTMLButtonElement
		expect(button.disabled).toBe(true)
		expect(button.title).toBe(LAST_REVIEW_FILE_REMOVE_HINT)
	})
})
