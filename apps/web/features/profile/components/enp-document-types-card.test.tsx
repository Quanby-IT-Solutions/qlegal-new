import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EnpDocumentTypesCard } from "./enp-document-types-card"

const createMutateAsync = vi.fn()
const updateMutateAsync = vi.fn()
const deleteMutateAsync = vi.fn()

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}))

vi.mock("@/features/enp-document-types/api/enp-document-types.hooks", () => ({
	useMyEnpDocumentTypesQuery: () => ({
		data: [
			{
				id: "dt_1",
				enpId: "enp_1",
				name: "memorandum of agreement",
				pricePhp: 1500,
				isActive: true,
				createdAt: new Date("2026-01-01T00:00:00.000Z"),
				updatedAt: new Date("2026-01-01T00:00:00.000Z"),
			},
		],
		isLoading: false,
		isError: false,
	}),
	useCreateEnpDocumentTypeMutation: () => ({
		mutateAsync: createMutateAsync,
		isPending: false,
	}),
	useUpdateEnpDocumentTypeMutation: () => ({
		mutateAsync: updateMutateAsync,
		isPending: false,
	}),
	useDeleteEnpDocumentTypeMutation: () => ({
		mutateAsync: deleteMutateAsync,
		isPending: false,
	}),
}))

const feeLabel = `₱${(1500).toLocaleString("en-PH")}`

describe("EnpDocumentTypesCard", () => {
	beforeEach(() => {
		createMutateAsync.mockReset()
		updateMutateAsync.mockReset()
		deleteMutateAsync.mockReset()
		deleteMutateAsync.mockResolvedValue({ ok: true, id: "dt_1" })
		vi.mocked(toast.success).mockReset()
		vi.mocked(toast.error).mockReset()
	})

	it("asks for confirmation in a platform modal before deleting a document type", async () => {
		const user = userEvent.setup()
		const confirmSpy = vi.spyOn(window, "confirm")
		render(<EnpDocumentTypesCard />)

		await user.click(screen.getByRole("button", { name: "Delete" }))

		const dialog = await screen.findByRole("alertdialog")
		expect(
			within(dialog).getByRole("heading", { name: "Delete document type?" })
		).toBeInTheDocument()
		expect(
			within(dialog).getByText(
				`This will permanently remove “memorandum of agreement” (${feeLabel}) from your document types & fees. This can't be undone.`
			)
		).toBeInTheDocument()
		expect(deleteMutateAsync).not.toHaveBeenCalled()
		expect(confirmSpy).not.toHaveBeenCalled()
		confirmSpy.mockRestore()
	})

	it("does not delete when the confirmation is cancelled", async () => {
		const user = userEvent.setup()
		render(<EnpDocumentTypesCard />)

		await user.click(screen.getByRole("button", { name: "Delete" }))
		const dialog = await screen.findByRole("alertdialog")
		await user.click(within(dialog).getByRole("button", { name: "Cancel" }))

		await waitFor(() => {
			expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
		})
		expect(deleteMutateAsync).not.toHaveBeenCalled()
	})

	it("deletes the type, then closes the modal", async () => {
		const user = userEvent.setup()
		render(<EnpDocumentTypesCard />)

		await user.click(screen.getByRole("button", { name: "Delete" }))
		const dialog = await screen.findByRole("alertdialog")
		await user.click(within(dialog).getByRole("button", { name: "Delete" }))

		await waitFor(() => {
			expect(deleteMutateAsync).toHaveBeenCalledWith("dt_1")
		})
		expect(toast.success).toHaveBeenCalledWith("Document type deleted")
		await waitFor(() => {
			expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
		})
	})

	it("keeps the modal open and shows an error when delete fails", async () => {
		const user = userEvent.setup()
		deleteMutateAsync.mockRejectedValue(new Error("Could not delete that type."))
		render(<EnpDocumentTypesCard />)

		await user.click(screen.getByRole("button", { name: "Delete" }))
		const dialog = await screen.findByRole("alertdialog")
		await user.click(within(dialog).getByRole("button", { name: "Delete" }))

		await waitFor(() => {
			expect(toast.error).toHaveBeenCalledWith("Could not delete that type.")
		})
		expect(screen.getByRole("alertdialog")).toBeInTheDocument()
	})
})
