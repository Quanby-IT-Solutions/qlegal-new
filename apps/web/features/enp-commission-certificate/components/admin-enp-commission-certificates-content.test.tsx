import { fireEvent, render, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AdminEnpCommissionCertificate } from "@repo/contracts"

import {
	certificateCapabilitiesFrom,
	NO_CERTIFICATE_CAPABILITIES,
} from "@/features/enp-commission-certificate/lib/certificate-capabilities"

import { AdminEnpCommissionCertificatesContent } from "./admin-enp-commission-certificates-content"

/** Super Admin and Operations Admin share these (T-008 §6). */
const STAFF_CAPS = certificateCapabilitiesFrom([
	"certificates.review",
	"certificates.revoke",
	"certificates.reapproveRevoked",
	"certificates.npnLookup",
])

const state = vi.hoisted(() => ({
	rows: [] as unknown[],
	totals: {} as Record<string, number>,
	listCalls: [] as { status?: string }[],
	listError: null as Error | null,
	approve: vi.fn(),
	reject: vi.fn(),
}))

vi.mock("@/features/enp-commission-certificate/api/enp-commission-certificate.hooks", () => ({
	useAdminEnpCommissionCertificatesQuery: (input: { status?: string; pageSize: number }) => {
		state.listCalls.push(input)
		if (input.pageSize === 1) {
			return { data: { items: [], total: state.totals[input.status ?? ""] ?? 0 } }
		}
		if (state.listError) {
			return { isPending: false, isError: true, error: state.listError, data: undefined }
		}
		return {
			isPending: false,
			isError: false,
			isFetched: true,
			isFetching: false,
			isPlaceholderData: false,
			data: { items: state.rows, total: state.rows.length },
		}
	},
	useApproveEnpCommissionCertificateMutation: () => ({ mutate: state.approve, isPending: false }),
	useRejectEnpCommissionCertificateMutation: () => ({ mutate: state.reject, isPending: false }),
	useRevokeEnpCommissionCertificateMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useVerifyNpnCommissionMutation: () => ({ mutate: vi.fn() }),
	useAdminUploadEnpCommissionCertificateMutation: () => ({ mutate: vi.fn(), isPending: false }),
}))
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock("sonner", () => ({ toast: toastMock }))
vi.mock("@/features/enp-commission-application/lib/commission-application-file-actions", () => ({
	openCommissionApplicationFile: vi.fn(async () => undefined),
}))

const base = {
	userId: "enp_1",
	fullName: "Atty. Ana Cruz",
	email: "ana@example.test",
	phone: null,
	status: "approved",
	fileObjectId: "file_1",
	submittedAt: "2026-11-10T16:30:00.000Z",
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
}

function row(overrides: Partial<typeof base> & Record<string, unknown>) {
	return { ...base, ...overrides } as unknown as AdminEnpCommissionCertificate
}

describe("AdminEnpCommissionCertificatesContent (T-007)", () => {
	beforeEach(() => {
		state.rows = []
		state.totals = { pending: 2, approved: 5, rejected: 1, revoked: 3 }
		state.listCalls.length = 0
		state.approve.mockReset()
		state.reject.mockReset()
		state.listError = null
		toastMock.error.mockReset()
	})

	/** What the oRPC client throws for a stale approve or reject (T-007 re-review). */
	const changedError = () =>
		Object.assign(
			new Error("This certificate changed since you opened it. Refresh and review it again."),
			{
				code: "CONFLICT",
				status: 409,
				data: {
					code: "commission_certificate_changed",
					currentStatus: "rejected",
					currentRevision: "7",
				},
			}
		)

	it("treats a stale reject like a stale upload: closes the dialog and shows the changed message", () => {
		state.rows = [row({ status: "pending", revision: "6" })]
		state.reject.mockImplementation((_input, options: { onError: (e: unknown) => void }) =>
			options.onError(changedError())
		)
		render(<AdminEnpCommissionCertificatesContent capabilities={STAFF_CAPS} />)
		fireEvent.click(screen.getByRole("button", { name: "Reject" }))
		fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Blurry scan" } })
		fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reject" }))

		expect(toastMock.error).toHaveBeenCalledWith(
			"This certificate changed since you opened it. Refresh and review it again.",
			{ description: "The list has been refreshed." }
		)
		expect(screen.queryByRole("dialog")).toBeNull()
	})

	it("shows the same changed message for a stale approve", () => {
		state.rows = [row({ status: "pending", revision: "6" })]
		vi.spyOn(window, "confirm").mockReturnValue(true)
		state.approve.mockImplementation((_input, options: { onError: (e: unknown) => void }) =>
			options.onError(changedError())
		)
		render(<AdminEnpCommissionCertificatesContent capabilities={STAFF_CAPS} />)
		fireEvent.click(screen.getByRole("button", { name: "Approve" }))
		expect(toastMock.error).toHaveBeenCalledWith(
			"This certificate changed since you opened it. Refresh and review it again.",
			{ description: "The list has been refreshed." }
		)
	})

	it("rejects with the revision the admin looked at (T-007 review)", () => {
		state.rows = [row({ status: "pending", revision: "6" })]
		render(<AdminEnpCommissionCertificatesContent capabilities={STAFF_CAPS} />)
		fireEvent.click(screen.getByRole("button", { name: "Reject" }))
		fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Blurry scan" } })
		const dialog = screen.getByRole("dialog")
		fireEvent.click(within(dialog).getByRole("button", { name: "Reject" }))
		expect(state.reject.mock.calls[0]![0]).toEqual({
			userId: "enp_1",
			reason: "Blurry scan",
			expectedRevision: "6",
		})
	})

	it("adds a Revoked metric fed by its own count query, and fixes the Active contrast (C-2)", () => {
		render(<AdminEnpCommissionCertificatesContent />)
		const revoked = screen.getByText("Approval removed after review").closest("[data-slot=card]")!
		expect(within(revoked as HTMLElement).getByText("3")).toBeInTheDocument()
		expect(state.listCalls.some(c => c.status === "revoked")).toBe(true)
		expect(screen.getByText("Active")).toHaveClass("text-emerald-700", "dark:text-emerald-300")
	})

	it("shows Revoke and the NPN tool to a superadmin only", () => {
		state.rows = [row({})]
		const { unmount } = render(<AdminEnpCommissionCertificatesContent capabilities={STAFF_CAPS} />)
		expect(
			screen.getByRole("button", { name: "Revoke certificate for Atty. Ana Cruz" })
		).toBeInTheDocument()
		expect(
			screen.getByRole("search", { name: "Verify NPN with Supreme Court" })
		).toBeInTheDocument()
		unmount()

		render(<AdminEnpCommissionCertificatesContent capabilities={NO_CERTIFICATE_CAPABILITIES} />)
		expect(screen.queryByRole("button", { name: /Revoke certificate for/ })).toBeNull()
		expect(screen.queryByRole("search", { name: "Verify NPN with Supreme Court" })).toBeNull()
	})

	it("opens the revoke dialog for the row", () => {
		state.rows = [row({})]
		render(<AdminEnpCommissionCertificatesContent capabilities={STAFF_CAPS} />)
		fireEvent.click(screen.getByRole("button", { name: "Revoke certificate for Atty. Ana Cruz" }))
		expect(screen.getByRole("alertdialog")).toHaveTextContent("Revoke commission certificate?")
	})

	it("shows a revoked row's time, reason, revoker and original approval, with View only", () => {
		state.rows = [
			row({
				status: "revoked",
				revokedAt: "2026-11-17T01:41:00.000Z",
				revokedByEmail: "super@example.test",
				revocationReason: "Mismatch with SC",
				revokedLineage: true,
			}),
		]
		render(<AdminEnpCommissionCertificatesContent capabilities={STAFF_CAPS} />)
		expect(screen.getAllByText("Revoked").length).toBeGreaterThan(0)
		expect(screen.getByText("Revoked 17/11/2026, 9:41 AM")).toBeInTheDocument()
		expect(screen.getByText("Reason: Mismatch with SC")).toBeInTheDocument()
		expect(screen.getByText("Revoked by super@example.test")).toBeInTheDocument()
		expect(screen.getByText("Approved 12/11/2026 by admin@example.test")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "View" })).toBeInTheDocument()
		expect(
			screen.queryByRole("button", { name: /Approve|Revoke certificate for|Reject/ })
		).toBeNull()
	})

	it("lets only a superadmin re-approve a revoked-lineage replacement", () => {
		const pending = row({
			status: "pending",
			revokedAt: "2026-11-17T01:41:00.000Z",
			revokedLineage: true,
		})
		state.rows = [pending]
		const { unmount } = render(
			<AdminEnpCommissionCertificatesContent capabilities={NO_CERTIFICATE_CAPABILITIES} />
		)
		expect(screen.getByText("Previously revoked")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /approve/i })).toBeNull()
		expect(screen.getByText("Re-approval isn't available for your role")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Reject" })).toBeInTheDocument()
		unmount()

		vi.spyOn(window, "confirm").mockReturnValue(true)
		render(<AdminEnpCommissionCertificatesContent capabilities={STAFF_CAPS} />)
		fireEvent.click(screen.getByRole("button", { name: "Re-approve" }))
		expect(window.confirm).toHaveBeenCalledWith(
			"Re-approve Atty. Ana Cruz? This restores notarization if their other credentials are valid. The revocation stays in history."
		)
		expect(state.approve.mock.calls[0]![0]).toEqual({ userId: "enp_1", expectedRevision: "3" })
	})

	it("shows Submitted and Reviewed in Philippine time (Ken answer 4)", () => {
		state.rows = [row({ status: "pending", reviewedAt: null, reviewedByEmail: null })]
		render(<AdminEnpCommissionCertificatesContent />)
		expect(screen.getByRole("columnheader", { name: "Submitted at (PHT)" })).toBeInTheDocument()
		// 16:30 UTC on 10 Nov is 12:30 AM on 11 Nov in Manila.
		expect(screen.getByText("11/11/2026, 12:30 AM")).toBeInTheDocument()
	})

	it("has a Revoked choice in the status filter", () => {
		render(<AdminEnpCommissionCertificatesContent />)
		fireEvent.click(screen.getByRole("combobox"))
		expect(screen.getByRole("option", { name: "Revoked" })).toBeInTheDocument()
	})

	it("uses the contrast-safe red for the list error (C-3)", () => {
		state.listError = new Error("Could not load certificates")
		render(<AdminEnpCommissionCertificatesContent />)
		const line = screen.getByText("Could not load certificates")
		expect(line).toHaveClass("text-red-700", "dark:text-red-300")
		expect(line).not.toHaveClass("text-destructive")
	})

	describe("upload on behalf (T-007 scope addition)", () => {
		it("offers Upload for a user to a superadmin only, and opens the dialog", () => {
			state.rows = [row({ status: "none", fileObjectId: null })]
			const { unmount } = render(<AdminEnpCommissionCertificatesContent />)
			expect(
				screen.queryByRole("button", { name: "Upload certificate for Atty. Ana Cruz" })
			).not.toBeInTheDocument()
			unmount()
			render(<AdminEnpCommissionCertificatesContent capabilities={STAFF_CAPS} />)
			fireEvent.click(screen.getByRole("button", { name: "Upload certificate for Atty. Ana Cruz" }))
			expect(screen.getByText("Upload certificate for Atty. Ana Cruz")).toBeInTheDocument()
			expect(screen.getByLabelText("Commission status certificate")).toBeInTheDocument()
		})

		it("says exactly why an approved certificate can't notarize", () => {
			state.rows = [
				row({ rollNo: null, npnCommissionNo: "", commissionValidUntil: null }),
				row({
					userId: "enp_2",
					commissionValidUntil: "2020-01-01",
					scCommissionStatus: "suspended",
				}),
				row({ userId: "enp_3" }),
			]
			render(<AdminEnpCommissionCertificatesContent />)
			expect(
				screen.getByText("Can't notarize: missing Roll number, NPN number, Validity date")
			).toBeInTheDocument()
			expect(
				screen.getByText("Can't notarize: validity expired; SC status suspended")
			).toBeInTheDocument()
			expect(screen.getByText("Credentials complete")).toBeInTheDocument()
		})

		it("marks a certificate a superadmin uploaded for the user", () => {
			state.rows = [row({ uploadedByEmail: "sa@example.test" })]
			render(<AdminEnpCommissionCertificatesContent capabilities={STAFF_CAPS} />)
			expect(screen.getByText("Uploaded for them by sa@example.test")).toBeInTheDocument()
		})

		it("has a No certificate choice in the status filter", () => {
			render(<AdminEnpCommissionCertificatesContent />)
			fireEvent.click(screen.getByRole("combobox"))
			expect(screen.getByRole("option", { name: "No certificate" })).toBeInTheDocument()
		})
	})
})
