import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { AdminIdentityAudit } from "@repo/contracts"

import { AdminIdentityAuditContent } from "./admin-identity-audit-content"

const state = vi.hoisted(() => ({
	status: "in_progress",
}))

vi.mock("next/navigation", () => ({
	useSearchParams: () => new URLSearchParams(`status=${state.status}`),
}))

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ data: { role: "admin" } }),
}))

vi.mock("@/features/admin/api/admin.hooks", () => ({
	useAdminIdentityAuditsQuery: () => ({
		data: [
			audit("old", "in_progress", "2026-12-01T00:00:00.000Z", "Older Case"),
			audit("approved", "approved", "2026-12-13T08:00:00.000Z", "Approved Case"),
			audit("new", "in_progress", "2026-12-13T01:00:00.000Z", "Newer Case"),
		],
		isLoading: false,
		isError: false,
	}),
	useNotifyIdentityAuditMutation: () => ({ isPending: false, mutate: vi.fn() }),
	useSyncIdentityAuditMutation: () => ({ isPending: false, mutate: vi.fn() }),
}))

function audit(
	id: string,
	status: AdminIdentityAudit["status"],
	submittedAt: string,
	userName: string
): AdminIdentityAudit {
	return {
		id,
		userId: id,
		userName,
		userEmail: `${id}@example.com`,
		hvTransactionId: id,
		status,
		documentType: "Identity verification",
		submittedAt,
		reviewedAt: null,
		reviewerNotes: null,
		hvDecisionReady: false,
		kycArtifactsMissing: false,
		outreachEmailedAt: null,
		outreachEmailCount: 0,
	}
}

describe("AdminIdentityAuditContent status query", () => {
	it("shows only in-progress cases, newest first, when opened from the overview card", () => {
		state.status = "in_progress"
		render(<AdminIdentityAuditContent />)

		const names = screen.getAllByRole("row").map(row => row.textContent ?? "")
		const newer = names.findIndex(text => text.includes("Newer Case"))
		const older = names.findIndex(text => text.includes("Older Case"))
		expect(newer).toBeGreaterThan(-1)
		expect(older).toBeGreaterThan(newer)
		expect(screen.queryByText("Approved Case")).not.toBeInTheDocument()
	})
})
