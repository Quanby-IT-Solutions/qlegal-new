import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AdminProfessionalDetailContent } from "./admin-professional-detail-content"

const state = vi.hoisted(() => ({
	result: {} as Record<string, unknown>,
	refetch: vi.fn(),
}))

vi.mock("@/features/admin/professionals/api/professionals.hooks", () => ({
	useProfessionalQuery: () => ({ refetch: state.refetch, ...state.result }),
	useProfessionalDocumentAccessMutation: () => ({ mutate: vi.fn(), isPending: false }),
}))

const dossier = {
	identity: {
		userId: "u1",
		firstName: "Ana",
		middleName: "",
		lastName: "Reyes",
		suffix: null,
		sealDisplayName: "ATTY. ANA REYES",
		photoUrl: null,
		email: "ana@example.test",
		phoneE164: null,
		subOrgName: "Reyes Law",
		role: "enp",
		roleLabel: "ENP",
		certificateStatus: "approved",
		notarization: { available: true, reason: null },
		sc: { status: "active", syncedAt: "2026-11-16T02:00:00.000Z", adminOverride: true },
	},
	credentials: {
		roll: { no: "12345", date: "2010-05-01" },
		npn: { no: "NPN-1", validUntil: "2027-12-31", validity: "ok" },
		ptr: null,
		ibp: { no: "IBP-9", date: "2026-01-10", chapter: "Makati" },
		mcle: null,
		ulas: null,
		courseCompletedAt: null,
		servicesProvided: [],
	},
	history: [
		{
			action: "revoked",
			at: "2026-11-10T03:00:00.000Z",
			actor: { kind: "staff", name: "Ops Person", roleLabel: "Operations Admin" },
			reason: "Expired commission",
		},
		{
			action: "submitted",
			at: "2026-11-01T03:00:00.000Z",
			actor: { kind: "professional" },
			reason: null,
		},
	],
	historyComplete: false,
	documents: [
		{ slot: "commission_certificate", files: [] },
		{
			slot: "ibp_card",
			files: [
				{
					index: 0,
					fileName: "IBP-card.jpg",
					mime: "image/jpeg",
					uploadedAt: "2026-11-01T03:00:00.000Z",
					available: true,
				},
			],
		},
	],
}

describe("AdminProfessionalDetailContent (T-008 design §9)", () => {
	beforeEach(() => {
		state.refetch.mockReset()
	})

	it("shows the audited notice, credentials, history and documents", () => {
		state.result = { isPending: false, isError: false, data: dossier }
		render(<AdminProfessionalDetailContent userId="u1" listQuery="role=enp" />)
		expect(screen.getByRole("note")).toHaveTextContent("Views of this page are audited.")
		expect(screen.getByRole("heading", { name: "Ana Reyes" })).toBeInTheDocument()
		expect(screen.getByText("12345 · 1 May 2010")).toBeInTheDocument()
		expect(screen.getByText("IBP-9 · Makati · 2026")).toBeInTheDocument()
		expect(screen.getByText("Admin override")).toBeInTheDocument()
		expect(screen.getAllByText("Not on file").length).toBeGreaterThanOrEqual(5)
		expect(screen.getByText("Revoked")).toBeInTheDocument()
		expect(screen.getByText(/Ops Person · Operations Admin/)).toBeInTheDocument()
		expect(screen.getByText(/by the professional/)).toBeInTheDocument()
		expect(screen.getByText("Expired commission")).toBeInTheDocument()
		expect(screen.getByText("Earlier history wasn't recorded.")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "View IBP-card.jpg" })).toBeInTheDocument()
		expect(screen.getByText("Back to list").closest("a")).toHaveAttribute(
			"href",
			"/admin/professionals?role=enp"
		)
		expect(document.body.textContent).not.toContain("maxwell")
	})

	it("fails closed when the view can't be audited", () => {
		state.result = {
			isPending: false,
			isError: true,
			error: { code: "INTERNAL_SERVER_ERROR", data: { reason: "audit_failed" } },
		}
		render(<AdminProfessionalDetailContent userId="u1" listQuery="" />)
		expect(
			screen.getByText("We couldn't record this view, so the details aren't shown. Try again.")
		).toBeInTheDocument()
		expect(screen.queryByText("12345")).not.toBeInTheDocument()
	})

	it("shows not found without a retry", () => {
		state.result = { isPending: false, isError: true, error: { code: "NOT_FOUND" } }
		render(<AdminProfessionalDetailContent userId="u1" listQuery="" />)
		expect(screen.getByText("This professional wasn't found.")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument()
	})
})
