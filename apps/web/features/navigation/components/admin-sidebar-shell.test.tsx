import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { AdminSidebarShell } from "@/features/navigation/components/admin-sidebar-shell"

vi.mock("next/navigation", () => ({
	usePathname: () => "/admin/bookings",
	useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}))
vi.mock("motion/react", async () => {
	const React = await import("react")
	return {
		motion: {
			div: ({ children, className }: { children?: React.ReactNode; className?: string }) =>
				React.createElement("div", { className }, children),
		},
	}
})
vi.mock("@/features/messages/api/messages.hooks", () => ({
	useConversationsQuery: () => ({ data: [] }),
}))
vi.mock("@/features/auth/api/session.hooks", () => ({
	useSignOutMutation: () => ({ mutate: vi.fn(), isPending: false }),
}))
const { Null } = vi.hoisted(() => ({ Null: () => null }))
vi.mock("@/core/components/mode-toggle", () => ({ ThemeSwitcher: Null }))
vi.mock("@/features/navigation/components/site-notifications-menu", () => ({
	SiteNotificationsMenu: Null,
}))
vi.mock("@/features/realtime/components/site-realtime-client", () => ({
	SiteRealtimeClient: Null,
}))

/**
 * T-014 QA-2: a sub_org_admin with a legacy client membership of another firm. The profile's
 * firmBranding is their own enterprise (backend: profileBrandingFirmId); the client workspace
 * (availableContexts.firm) names the foreign firm. The admin shell labels the owned enterprise.
 */
describe("AdminSidebarShell org label (T-014 QA-2)", () => {
	it("shows the owned enterprise, not the foreign client workspace, on /admin/bookings", () => {
		const profile = {
			role: "sub_org_admin",
			firmBranding: {
				subOrgId: "own",
				name: "Own Enterprise",
				primaryColor: null,
				accentColor: null,
				logoUrl: null,
			},
			activeContext: "firm",
			availableContexts: { personal: true, firm: { subOrgId: "foreign", name: "Foreign Firm" } },
		}
		render(
			<AdminSidebarShell
				user={{ name: "Admin", email: "admin@t014.test" }}
				profile={profile as never}
				role={"sub_org_admin" as never}
			>
				<p>bookings</p>
			</AdminSidebarShell>
		)

		expect(screen.getByRole("link", { name: "Own Enterprise Admin Portal" })).toBeTruthy()
		expect(screen.queryByText("Foreign Firm")).toBeNull()
		expect(screen.queryByRole("link", { name: /Foreign Firm/ })).toBeNull()
	})
})
