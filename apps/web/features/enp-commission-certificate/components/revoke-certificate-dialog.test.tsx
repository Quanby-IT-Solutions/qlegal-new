import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AdminEnpCommissionCertificate } from "@repo/contracts"

import { RevokeCertificateDialog } from "./revoke-certificate-dialog"

type MutateOptions = {
	onSuccess?: (row: AdminEnpCommissionCertificate) => void
	onError?: (error: unknown) => void
}

const state = vi.hoisted(() => ({
	isPending: false,
	mutate: vi.fn(),
	toastError: vi.fn(),
}))

vi.mock("@/features/enp-commission-certificate/api/enp-commission-certificate.hooks", () => ({
	useRevokeEnpCommissionCertificateMutation: () => ({
		mutate: state.mutate,
		isPending: state.isPending,
	}),
}))
vi.mock("sonner", () => ({ toast: { error: state.toastError, success: vi.fn() } }))

const row: AdminEnpCommissionCertificate = {
	userId: "enp_1",
	fullName: "Atty. Ana Cruz",
	email: "ana@example.test",
	phone: null,
	status: "approved",
	fileObjectId: "file_1",
	submittedAt: "2026-11-10T01:00:00.000Z",
	reviewedAt: "2026-11-12T02:30:00.000Z",
	reviewedByEmail: "admin@example.test",
	rejectionReason: null,
	rollNo: "12345",
	npnCommissionNo: "NPN-2025-012345",
	commissionValidUntil: "2027-12-31",
	servicesProvided: [],
	revision: "3",
	revokedAt: null,
	revokedByEmail: null,
	revocationReason: null,
	revokedLineage: false,
} as unknown as AdminEnpCommissionCertificate

function renderDialog(overrides: Partial<Parameters<typeof RevokeCertificateDialog>[0]> = {}) {
	const props = {
		row,
		onClose: vi.fn(),
		onView: vi.fn(),
		onRevoked: vi.fn(),
		...overrides,
	}
	render(<RevokeCertificateDialog {...props} />)
	return props
}

const reasonField = () => screen.getByLabelText("Reason (the ENP will see this)")
const submitButton = () => screen.getByRole("button", { name: "Revoke certificate" })

describe("RevokeCertificateDialog", () => {
	beforeEach(() => {
		state.isPending = false
		state.mutate.mockReset()
		state.toastError.mockReset()
	})

	it("shows the exact title, context and freeze warning", () => {
		renderDialog()
		expect(screen.getByRole("alertdialog")).toBeInTheDocument()
		expect(screen.getByText("Revoke commission certificate?")).toBeInTheDocument()
		expect(screen.getByText("Atty. Ana Cruz · ana@example.test")).toBeInTheDocument()
		expect(screen.getByText("NPN-2025-012345")).toBeInTheDocument()
		expect(screen.getByText(/Approved 12\/11\/2026 by admin@example\.test/)).toBeInTheDocument()
		expect(
			screen.getByText("Notarization and new room admission will be frozen.")
		).toBeInTheDocument()
	})

	it("keeps submit disabled for a blank or whitespace reason", () => {
		renderDialog()
		expect(submitButton()).toBeDisabled()
		fireEvent.change(reasonField(), { target: { value: "    " } })
		fireEvent.blur(reasonField())
		expect(submitButton()).toBeDisabled()
		expect(screen.getByText("Enter a reason. Spaces alone don't count.")).toBeInTheDocument()
		expect(screen.getByText("0/500")).toBeInTheDocument()
	})

	it("keeps an over-long paste visible and explains the limit (no maxLength cut-off)", () => {
		renderDialog()
		const long = "x".repeat(536)
		fireEvent.change(reasonField(), { target: { value: long } })
		expect(reasonField()).toHaveValue(long)
		expect(screen.getByText("536/500")).toBeInTheDocument()
		expect(screen.getByText("Keep the reason to 500 characters or fewer.")).toBeInTheDocument()
		expect(reasonField()).toHaveAttribute("aria-invalid", "true")
		expect(submitButton()).toBeDisabled()
	})

	it("sends the trimmed reason and the row's revision once, then reports success", () => {
		state.mutate.mockImplementation((_input, options: MutateOptions) =>
			options.onSuccess?.({ ...row, status: "revoked" })
		)
		const props = renderDialog()
		fireEvent.change(reasonField(), { target: { value: "  Does not match SC record  " } })
		fireEvent.click(submitButton())
		expect(state.mutate).toHaveBeenCalledTimes(1)
		expect(state.mutate.mock.calls[0]![0]).toEqual({
			userId: "enp_1",
			reason: "Does not match SC record",
			expectedRevision: "3",
		})
		expect(props.onRevoked).toHaveBeenCalledWith(expect.objectContaining({ status: "revoked" }))
		expect(props.onClose).toHaveBeenCalled()
	})

	it("blocks a double submit while the first request is in flight", () => {
		renderDialog()
		fireEvent.change(reasonField(), { target: { value: "Reason" } })
		fireEvent.click(submitButton())
		fireEvent.click(submitButton())
		expect(state.mutate).toHaveBeenCalledTimes(1)
	})

	it("stays open on a stale conflict, keeps the reason and retries with the new revision", () => {
		state.mutate.mockImplementationOnce((_input, options: MutateOptions) =>
			options.onError?.({
				code: "CONFLICT",
				data: { currentStatus: "approved", currentRevision: "5" },
			})
		)
		const props = renderDialog()
		fireEvent.change(reasonField(), { target: { value: "Reason kept" } })
		fireEvent.click(submitButton())
		expect(
			screen.getByText("This certificate changed since you opened this dialog.")
		).toBeInTheDocument()
		expect(reasonField()).toHaveValue("Reason kept")
		expect(props.onClose).not.toHaveBeenCalled()
		fireEvent.click(submitButton())
		expect(state.mutate.mock.calls[1]![0]).toMatchObject({ expectedRevision: "5" })
	})

	it("closes with 'Already revoked' when someone else revoked first", () => {
		state.mutate.mockImplementation((_input, options: MutateOptions) =>
			options.onError?.({
				code: "CONFLICT",
				data: { currentStatus: "revoked", currentRevision: "4" },
			})
		)
		const props = renderDialog()
		fireEvent.change(reasonField(), { target: { value: "Reason" } })
		fireEvent.click(submitButton())
		expect(state.toastError).toHaveBeenCalledWith("Already revoked", expect.anything())
		expect(props.onClose).toHaveBeenCalled()
	})

	it("closes with the no-longer-approved toast naming the current status", () => {
		state.mutate.mockImplementation((_input, options: MutateOptions) =>
			options.onError?.({
				code: "CONFLICT",
				data: { currentStatus: "pending", currentRevision: "4" },
			})
		)
		renderDialog()
		fireEvent.change(reasonField(), { target: { value: "Reason" } })
		fireEvent.click(submitButton())
		expect(state.toastError).toHaveBeenCalledWith("This certificate is no longer approved", {
			description:
				"Its status is now Pending, so it can't be revoked. The list has been refreshed.",
		})
	})

	it("closes on FORBIDDEN with the superadmin-only toast", () => {
		state.mutate.mockImplementation((_input, options: MutateOptions) =>
			options.onError?.({ code: "FORBIDDEN" })
		)
		const props = renderDialog()
		fireEvent.change(reasonField(), { target: { value: "Reason" } })
		fireEvent.click(submitButton())
		expect(state.toastError).toHaveBeenCalledWith(
			"You can't revoke certificates",
			expect.anything()
		)
		expect(props.onClose).toHaveBeenCalled()
	})

	it("shows an inline failure on a network error, keeps the reason and moves focus to it", async () => {
		state.mutate.mockImplementation((_input, options: MutateOptions) =>
			options.onError?.(new TypeError("Failed to fetch"))
		)
		const props = renderDialog()
		fireEvent.change(reasonField(), { target: { value: "Reason kept" } })
		fireEvent.click(submitButton())
		const alert = screen.getByRole("alert")
		expect(alert).toHaveTextContent("Couldn't revoke the certificate.")
		await waitFor(() => expect(alert).toHaveFocus())
		expect(reasonField()).toHaveValue("Reason kept")
		expect(props.onClose).not.toHaveBeenCalled()
	})

	it("shows the Revoking state with everything disabled", () => {
		state.isPending = true
		renderDialog()
		expect(screen.getByRole("button", { name: "Revoking…" })).toBeDisabled()
		expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled()
		expect(reasonField()).toBeDisabled()
	})
})
