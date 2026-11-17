import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { capabilitiesFor } from "@repo/contracts"

import AdminSecurityPage from "./page"

const state = vi.hoisted(() => ({ role: "maxwell" }))

vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn(async () => ({
		role: state.role,
		email: "ops@example.test",
		capabilities: capabilitiesFor(state.role),
	})),
}))
vi.mock("@/features/settings/components/security/password-card", () => ({
	PasswordCard: () => <div>password card</div>,
}))
vi.mock("@/features/settings/components/security/email-mfa-card", () => ({
	EmailMfaCard: ({ email }: { email: string }) => <div>mfa card {email}</div>,
}))
vi.mock("@/features/settings/components/security/sessions-card", () => ({
	SessionsCard: () => <div>sessions card</div>,
}))

describe("/admin/security (T-008 §4A)", () => {
	it("shows the three cards to the Operations Admin", async () => {
		state.role = "maxwell"
		render(await AdminSecurityPage())
		expect(screen.getByRole("heading", { name: "Security" })).toBeInTheDocument()
		expect(screen.getByText("password card")).toBeInTheDocument()
		expect(screen.getByText("mfa card ops@example.test")).toBeInTheDocument()
		expect(screen.getByText("sessions card")).toBeInTheDocument()
	})

	it("denies roles without account.security", async () => {
		state.role = "accounting"
		render(await AdminSecurityPage())
		expect(screen.queryByText("password card")).not.toBeInTheDocument()
	})
})
