import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ClientSidebarShell } from "@/features/navigation/components/client-sidebar-shell"
import { sidebarNavLinkClassName } from "@/features/navigation/components/sidebar-nav-highlight"

const SETTLE_TIMEOUT_MS = 5_000
let pathname = "/templates"

vi.mock("next/navigation", () => ({
	usePathname: () => pathname,
	useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}))
vi.mock("motion/react", async () => {
	const React = await import("react")
	function MotionNode({
		children,
		className,
		animate,
		initial: _initial,
		transition: _transition,
		style: _style,
		...props
	}: {
		children?: React.ReactNode
		className?: string
		animate?: unknown
		initial?: unknown
		transition?: unknown
		style?: unknown
	}) {
		return React.createElement(
			"div",
			{ className, "data-animate": JSON.stringify(animate), ...props },
			children
		)
	}
	return {
		useReducedMotion: () => false,
		motion: { div: MotionNode, span: MotionNode },
	}
})
vi.mock("@/features/messages/api/messages.hooks", () => ({
	useConversationsQuery: () => ({ data: [] }),
}))
vi.mock("@/features/auth/api/session.hooks", () => ({
	useSignOutMutation: () => ({ mutate: vi.fn(), isPending: false }),
}))
const { Null } = vi.hoisted(() => ({ Null: () => null }))
vi.mock("@/core/components/enotarization-ph-notice", () => ({
	EnotarizationPhNotice: Null,
	NavigationNoticeButton: Null,
	PageNoticeProvider: ({ children }: { children: React.ReactNode }) => children,
}))
vi.mock("@/core/components/mode-toggle", () => ({ ThemeSwitcher: Null }))
vi.mock("@/features/navigation/components/header-expiry-warnings", () => ({
	HeaderExpiryWarningIndicator: Null,
	HeaderExpiryWarningStrip: Null,
}))
vi.mock("@/features/navigation/components/sidebar-account-menu", () => ({
	SidebarAccountMenu: Null,
}))
vi.mock("@/features/navigation/components/site-notifications-menu", () => ({
	SiteNotificationsMenu: Null,
}))
vi.mock("@/features/realtime/components/site-realtime-client", () => ({
	SiteRealtimeClient: Null,
}))
vi.mock("@/features/whats-new/components/whats-new-menu", () => ({ WhatsNewMenu: Null }))

describe("ClientSidebarShell selected nav", () => {
	beforeEach(() => {
		pathname = "/templates"
	})

	it("marks the current route with the strong selected bubble and leaves hover for inactive items", async () => {
		render(
			<ClientSidebarShell user={null}>
				<p>page</p>
			</ClientSidebarShell>
		)
		const active = await screen.findByRole(
			"link",
			{ name: "Templates" },
			{ timeout: SETTLE_TIMEOUT_MS }
		)
		expect(active.getAttribute("data-active")).not.toBeNull()
		expect(active.className).toContain("data-active:font-semibold")
		expect(active.className).toContain("data-active:text-white")
		expect(active.className).toContain("hover:bg-[#F3F6FB]")
		expect(active.className).toContain("dark:hover:bg-[#152445]")
		expect(active.className).toContain("data-active:hover:bg-transparent")
		expect(active.className).not.toContain("bg-sidebar-accent/80")
		expect(active.className).not.toContain("ring-1")
		expect(active.querySelector("[data-sidebar-nav-bubble]")).toBeTruthy()
		expect(active.querySelector("[data-sidebar-nav-bubble]")?.className).toContain("bg-[#1F4FB8]")
		expect(active.querySelector("[data-sidebar-nav-bubble]")?.className).toContain(
			"dark:bg-[#3B6FD8]"
		)

		const hovered = screen.getByRole("link", { name: "Recordings" })
		expect(hovered.getAttribute("data-active")).toBeNull()
		expect(hovered.className).toContain("hover:bg-[#F3F6FB]")
		expect(hovered.querySelector("[data-sidebar-nav-bubble]")).toBeTruthy()
		expect(sidebarNavLinkClassName).toContain("hover:bg-[#F3F6FB]")
	})

	it("shows a Support link under Tools below Billing statements", async () => {
		render(
			<ClientSidebarShell user={null}>
				<p>page</p>
			</ClientSidebarShell>
		)
		const billing = await screen.findByRole(
			"link",
			{ name: "Billing statements" },
			{ timeout: SETTLE_TIMEOUT_MS }
		)
		const support = screen.getByRole("link", { name: "Support" })
		expect(support.getAttribute("href")).toBe("https://support.notario.ph/")
		expect(support.getAttribute("target")).toBe("_blank")
		expect(support.getAttribute("rel")).toBe("noopener noreferrer")
		expect(billing.compareDocumentPosition(support) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
		expect(support.closest("[data-sidebar=group]")?.textContent).toContain("Tools")
	})

	it("lists Transactions above Templates under Notarization", async () => {
		render(
			<ClientSidebarShell user={null}>
				<p>page</p>
			</ClientSidebarShell>
		)
		const transactions = await screen.findByRole(
			"link",
			{ name: "Transactions" },
			{ timeout: SETTLE_TIMEOUT_MS }
		)
		const templates = screen.getByRole("link", { name: "Templates" })
		expect(transactions.compareDocumentPosition(templates) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
	})
})
