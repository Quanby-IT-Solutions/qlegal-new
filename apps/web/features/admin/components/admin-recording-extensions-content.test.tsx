import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AdminRecordingAccessExtension } from "@repo/contracts"

import { AdminRecordingExtensionsContent } from "./admin-recording-extensions-content"

let items: AdminRecordingAccessExtension[] = []
const listFilters: string[] = []
const markRefunded = vi.fn()
let markRefundedPending = false

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/features/recordings/api/recordings.hooks", () => ({
	useAdminRecordingAccessExtensionsQuery: (filter: string) => {
		listFilters.push(filter)
		return {
			isPending: false,
			isError: false,
			data: { items, total: items.length, page: 1, pageSize: 20 },
		}
	},
	useAdminConfirmRecordingAccessExtensionMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useAdminRejectRecordingAccessExtensionMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useAdminMarkRecordingAccessExtensionRefundedMutation: () => ({
		mutate: markRefunded,
		isPending: markRefundedPending,
	}),
	useRecordingAccessExtensionProofUrlMutation: () => ({
		mutate: vi.fn(),
		reset: vi.fn(),
		isPending: false,
		data: undefined,
	}),
}))

function extension(overrides: Partial<AdminRecordingAccessExtension> = {}) {
	return {
		paymentIntentId: "pi-1",
		userId: "user-1",
		userName: "Ana Client",
		userEmail: "ana@example.test",
		appointmentId: "apt-1",
		fileObjectId: "file-1",
		appointmentTitle: "Deed of Sale",
		fileName: "1.mp4",
		amountPhp: 50,
		status: "processing",
		proofStatus: "submitted",
		referenceNo: "REF-1",
		proofSubmittedAt: "2026-11-15T00:00:00.000Z",
		rejectionReason: null,
		hasProof: true,
		needsRefund: false,
		needsRefundReason: null,
		needsRefundFlaggedAt: null,
		refundResolvedAt: null,
		createdAt: "2026-11-14T00:00:00.000Z",
		confirmedAt: null,
		...overrides,
	} satisfies AdminRecordingAccessExtension
}

describe("AdminRecordingExtensionsContent: needs refund", () => {
	beforeEach(() => {
		items = []
		listFilters.length = 0
		markRefunded.mockReset()
		markRefundedPending = false
	})

	it("flags a request that cannot be honoured with a 'Needs refund' badge", () => {
		items = [
			extension({
				needsRefund: true,
				needsRefundReason: "all_recordings_already_covered",
				needsRefundFlaggedAt: "2026-11-15T08:00:00.000Z",
			}),
		]

		render(<AdminRecordingExtensionsContent />)

		expect(
			screen.getByText("Needs refund", { selector: '[data-slot="badge"]' })
		).toBeInTheDocument()
		expect(screen.queryByText("Submitted", { selector: '[data-slot="badge"]' })).toBeNull()
		expect(screen.getByText(/refund this transfer by hand/i)).toBeInTheDocument()
	})

	it("does not offer Confirm or Reject on a flagged request", () => {
		items = [extension({ needsRefund: true })]

		render(<AdminRecordingExtensionsContent />)

		expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Reject" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "View proof" })).toBeInTheDocument()
	})

	it("an ordinary submitted request has no badge and keeps Confirm and Reject", () => {
		items = [extension()]

		render(<AdminRecordingExtensionsContent />)

		expect(screen.queryByText("Needs refund", { selector: '[data-slot="badge"]' })).toBeNull()
		expect(screen.getByText("Submitted", { selector: '[data-slot="badge"]' })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Confirm" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Reject" })).toBeInTheDocument()
	})
	it("the Needs refund filter asks for needs_refund intents and still hides Confirm and Reject", async () => {
		items = [extension({ needsRefund: true })]
		const user = userEvent.setup()

		render(<AdminRecordingExtensionsContent />)

		expect(listFilters).toEqual(["submitted"])
		await user.click(screen.getByRole("combobox", { name: "Status" }))
		await user.click(await screen.findByRole("option", { name: "Needs refund" }))

		expect(listFilters.at(-1)).toBe("needs_refund")
		expect(screen.getByRole("combobox", { name: "Status" })).toHaveTextContent("Needs refund")
		expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Reject" })).not.toBeInTheDocument()
	})

	describe("Mark refunded", () => {
		it("is offered on a flagged request only", () => {
			items = [
				extension({ paymentIntentId: "flagged", needsRefund: true }),
				extension({ paymentIntentId: "plain" }),
			]

			render(<AdminRecordingExtensionsContent />)

			expect(screen.getAllByRole("button", { name: "Mark refunded" })).toHaveLength(1)
		})

		it("asks for confirmation first and does nothing until it is given", () => {
			items = [extension({ needsRefund: true, amountPhp: 50, referenceNo: "REF-1" })]
			render(<AdminRecordingExtensionsContent />)

			fireEvent.click(screen.getByRole("button", { name: "Mark refunded" }))

			const dialog = screen.getByRole("alertdialog")
			expect(
				within(dialog).getByText(/sent ₱50 \(reference REF-1\) back to Ana Client/)
			).toBeInTheDocument()
			expect(markRefunded).not.toHaveBeenCalled()

			fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))
			expect(markRefunded).not.toHaveBeenCalled()
		})

		it("marks the request refunded once confirmed", () => {
			items = [extension({ paymentIntentId: "pi-flagged", needsRefund: true })]
			render(<AdminRecordingExtensionsContent />)

			fireEvent.click(screen.getByRole("button", { name: "Mark refunded" }))
			fireEvent.click(
				within(screen.getByRole("alertdialog")).getByRole("button", { name: "Mark refunded" })
			)

			expect(markRefunded).toHaveBeenCalledTimes(1)
			expect(markRefunded.mock.calls[0]![0]).toBe("pi-flagged")
		})

		it("disables the confirmation while it is saving", () => {
			markRefundedPending = true
			items = [extension({ needsRefund: true })]
			render(<AdminRecordingExtensionsContent />)

			fireEvent.click(screen.getByRole("button", { name: "Mark refunded" }))

			expect(
				within(screen.getByRole("alertdialog")).getByRole("button", { name: "Saving…" })
			).toBeDisabled()
		})

		it("a refunded request shows as Refunded with no actions to take", () => {
			items = [
				extension({
					status: "refunded",
					proofStatus: "refunded",
					refundResolvedAt: "2026-11-16T01:00:00.000Z",
				}),
			]

			render(<AdminRecordingExtensionsContent />)

			expect(screen.getByText("Refunded", { selector: '[data-slot="badge"]' })).toBeInTheDocument()
			expect(screen.queryByText("Needs refund", { selector: '[data-slot="badge"]' })).toBeNull()
			expect(screen.queryByRole("button", { name: "Mark refunded" })).toBeNull()
			expect(screen.queryByRole("button", { name: "Confirm" })).toBeNull()
			expect(screen.queryByRole("button", { name: "Reject" })).toBeNull()
		})
	})
})
