import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AdminIdentityAudit } from "@repo/contracts"

import { AdminIdentityApproveDialog } from "./admin-identity-approve-dialog"

const state = vi.hoisted(() => ({
	mutate: vi.fn(),
	toastError: vi.fn(),
	toastSuccess: vi.fn(),
}))

vi.mock("@/features/admin/api/admin.hooks", () => ({
	useApproveIdentityAuditMutation: () => ({ mutate: state.mutate, isPending: false }),
}))
vi.mock("sonner", () => ({ toast: { error: state.toastError, success: state.toastSuccess } }))

const entry = {
	id: "txn-1",
	userId: "u1",
	userName: "Ana Cruz",
	userEmail: "ana@example.test",
	hvTransactionId: "hv-1",
	status: "manually_declined",
	adminApprovable: true,
} as unknown as AdminIdentityAudit

describe("AdminIdentityApproveDialog", () => {
	beforeEach(() => {
		state.mutate.mockReset()
		state.toastError.mockClear()
		state.toastSuccess.mockClear()
	})

	it("needs a reason before it can approve", () => {
		render(<AdminIdentityApproveDialog entry={entry} onClose={vi.fn()} />)
		const button = screen.getByRole("button", { name: "Approve KYC" })
		expect(button).toBeDisabled()
		fireEvent.change(screen.getByLabelText("Reason (required)"), { target: { value: "   " } })
		expect(button).toBeDisabled()
	})

	it("sends the trimmed reason and closes on success", () => {
		state.mutate.mockImplementation((_input, opts: { onSuccess: () => void }) => opts.onSuccess())
		const onClose = vi.fn()
		render(<AdminIdentityApproveDialog entry={entry} onClose={onClose} />)
		fireEvent.change(screen.getByLabelText("Reason (required)"), {
			target: { value: "  ID valid, face matches  " },
		})
		fireEvent.click(screen.getByRole("button", { name: "Approve KYC" }))
		expect(state.mutate).toHaveBeenCalledWith(
			{ id: "txn-1", reason: "ID valid, face matches" },
			expect.anything()
		)
		expect(state.toastSuccess).toHaveBeenCalled()
		expect(onClose).toHaveBeenCalled()
	})

	it("shows the server error and stays open", () => {
		state.mutate.mockImplementation((_input, opts: { onError: (e: unknown) => void }) =>
			opts.onError(new Error("Only declined or manually declined KYC records can be approved."))
		)
		const onClose = vi.fn()
		render(<AdminIdentityApproveDialog entry={entry} onClose={onClose} />)
		fireEvent.change(screen.getByLabelText("Reason (required)"), { target: { value: "x" } })
		fireEvent.click(screen.getByRole("button", { name: "Approve KYC" }))
		expect(state.toastError).toHaveBeenCalledWith(
			"Only declined or manually declined KYC records can be approved."
		)
		expect(onClose).not.toHaveBeenCalled()
	})
})
