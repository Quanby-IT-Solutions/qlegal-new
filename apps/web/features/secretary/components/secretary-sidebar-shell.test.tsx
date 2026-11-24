import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { SessionBootstrap } from "@repo/contracts"

import { SecretarySidebarShell } from "./secretary-sidebar-shell"

const pathnameState = vi.hoisted(() => ({ value: "/secretary" }))

vi.mock("next/navigation", () => ({
	usePathname: () => pathnameState.value,
}))

vi.mock("@/features/auth/api/session.hooks", () => ({
	useSignOutMutation: () => ({ isPending: false, mutate: vi.fn() }),
}))

vi.mock("@/features/messages/api/messages.hooks", () => ({
	useConversationsQuery: () => ({ data: [] }),
}))

vi.mock("@/features/realtime/components/site-realtime-client", () => ({
	SiteRealtimeClient: () => null,
}))

vi.mock("./secretary-realtime-notifier", () => ({
	SecretaryRealtimeNotifier: () => null,
}))

describe("SecretarySidebarShell", () => {
	it("provides a shared daily overview header with the navigation toggle", () => {
		render(
			<SecretarySidebarShell user={{ name: "Local secretary", email: "secretary@example.com" }}>
				<p>Overview content</p>
			</SecretarySidebarShell>
		)

		expect(screen.getByRole("heading", { name: "Daily overview" })).toBeInTheDocument()
		expect(screen.getByText("Assigned ENP activity and pending work.")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Toggle Sidebar" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /new request/i })).not.toBeInTheDocument()
	})

	it("places request history beside the Requests header without adding a sidebar item", () => {
		pathnameState.value = "/secretary/requests"
		render(
			<SecretarySidebarShell user={{ name: "Local secretary", email: "secretary@example.com" }}>
				<p>Requests content</p>
			</SecretarySidebarShell>
		)

		expect(screen.getByRole("button", { name: "Open request history" })).toHaveAttribute(
			"href",
			"/secretary/requests/history"
		)
		expect(screen.queryByRole("link", { name: "Request history" })).not.toBeInTheDocument()
		pathnameState.value = "/secretary"
	})

	it("provides the ENP-style account and support controls in the site nav", async () => {
		const user = userEvent.setup()
		render(
			<SecretarySidebarShell user={{ name: "Local secretary", email: "secretary@example.com" }}>
				<p>Secretary content</p>
			</SecretarySidebarShell>
		)

		expect(screen.getByRole("button", { name: /switch to (dark|light) mode/i })).toBeInTheDocument()
		const accountTrigger = screen.getByRole("button", { name: "Open account menu" })
		accountTrigger.focus()
		await user.keyboard("{Enter}")

		expect(screen.getByRole("menuitem", { name: "My Profile" })).toHaveAttribute("href", "/profile")
		expect(screen.getByRole("menuitem", { name: "Settings" })).toHaveAttribute("href", "/settings")
		expect(screen.getByRole("menuitem", { name: "Help & Support" })).toHaveAttribute(
			"href",
			"https://support.notario.ph/"
		)
		expect(screen.getByRole("menuitem", { name: "Sign out" })).toBeInTheDocument()
	})

	it("applies firm theme CSS variables when firm branding is present", () => {
		const profile = {
			firmBranding: {
				subOrgId: "firm-1",
				name: "Acme Law",
				primaryColor: "#123456",
				accentColor: "#654321",
				logoUrl: null,
			},
			secretaryKind: "enp",
		} as SessionBootstrap

		const { container } = render(
			<SecretarySidebarShell
				user={{ name: "Firm secretary", email: "sec@acme.test" }}
				profile={profile}
			>
				<p>Branded content</p>
			</SecretarySidebarShell>
		)

		const themed = container.querySelector("[style*='--primary']")
		expect(themed).toBeTruthy()
		expect(themed).toHaveStyle({ "--primary": "#123456" })
		expect(screen.getByRole("link", { name: /Acme Law/i })).toBeInTheDocument()
	})
})
