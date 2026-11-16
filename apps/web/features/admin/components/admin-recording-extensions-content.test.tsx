import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AdminRecordingAccessExtension } from "@repo/contracts"

import { AdminRecordingExtensionsContent } from "./admin-recording-extensions-content"

let items: AdminRecordingAccessExtension[] = []
const listFilters: string[] = []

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
		createdAt: "2026-11-14T00:00:00.000Z",
		confirmedAt: null,
		...overrides,
	} satisfies AdminRecordingAccessExtension
}

describe("AdminRecordingExtensionsContent: needs refund", () => {
	beforeEach(() => {
		items = []
		listFilters.length = 0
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
		expect(screen.getByRole("button", { name: "Confirm" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Reject" })).toBeInTheDocument()
	})
})
