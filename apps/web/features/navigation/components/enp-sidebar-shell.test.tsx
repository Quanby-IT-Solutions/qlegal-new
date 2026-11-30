import type { ReactNode } from "react"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EnpSidebarShell } from "@/features/navigation/components/enp-sidebar-shell"

const SETTLE_TIMEOUT_MS = 5_000
let pathname = "/notarized"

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
		motion: {
			div: MotionNode,
			span: MotionNode,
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
vi.mock("@/core/components/enotarization-ph-notice", () => ({
	EnotarizationPhNotice: Null,
	NavigationNoticeButton: Null,
	PageNoticeProvider: ({ children }: { children: ReactNode }) => children,
}))
vi.mock("@/core/components/mode-toggle", () => ({ ThemeSwitcher: Null }))
vi.mock("@/features/enp-client-invite/components/enp-client-invite-sidebar-qr", () => ({
	EnpClientInviteSidebarQr: Null,
}))
vi.mock("@/features/firm-client-invite/components/firm-client-invite-sidebar-qr", () => ({
	FirmClientInviteSidebarQr: Null,
}))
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
vi.mock("@/features/vouchers/components/redeem-voucher-dialog", () => ({
	RedeemVoucherDialog: Null,
}))
vi.mock("@/features/whats-new/components/whats-new-menu", () => ({ WhatsNewMenu: Null }))

function renderShell(profile: Record<string, unknown> = { role: "enp" }) {
	return render(
		<EnpSidebarShell user={null} profile={profile as never}>
			<p>page</p>
		</EnpSidebarShell>
	)
}

describe("EnpSidebarShell sections", () => {
	beforeEach(() => {
		pathname = "/notarized"
	})

	it("groups items under role headings with captions, labels unchanged", async () => {
		renderShell()
		const notary = await screen.findByRole(
			"group",
			{ name: "Notary work" },
			{ timeout: SETTLE_TIMEOUT_MS }
		)
		expect(within(notary).getByText("Documents you notarize for clients")).toBeTruthy()
		for (const label of [
			"Appointments",
			"Available Documents",
			"Recordings",
			"Notarial Book (ENB)",
			"Templates",
		]) {
			expect(within(notary).getByRole("link", { name: label })).toBeTruthy()
		}
		const mine = screen.getByRole("group", { name: "My documents" })
		expect(within(mine).getByText("Documents you want notarized yourself")).toBeTruthy()
		expect(within(mine).getByRole("link", { name: "Transactions" })).toBeTruthy()
		expect(within(mine).getByRole("link", { name: "Notarized" })).toBeTruthy()
		const tools = screen.getByRole("group", { name: "Account & tools" })
		expect(within(tools).getByRole("link", { name: "QChat" })).toBeTruthy()
		expect(within(tools).getByRole("link", { name: "Billing accounts" })).toBeTruthy()
		expect(
			within(screen.getByRole("group", { name: "Overview" })).getByRole("link", {
				name: "Dashboard",
			})
		).toBeTruthy()
	})

	it("keeps active-state highlighting on the current route", async () => {
		renderShell()
		const link = await screen.findByRole(
			"link",
			{ name: "Notarized" },
			{ timeout: SETTLE_TIMEOUT_MS }
		)
		expect(link.getAttribute("data-active")).not.toBeNull()
		expect(link.className).toContain("data-active:font-semibold")
		expect(link.className).toContain("data-active:text-white")
		expect(link.className).toContain("hover:bg-[#F3F6FB]")
		expect(link.className).toContain("dark:hover:bg-[#152445]")
		expect(link.className).toContain("data-active:hover:bg-transparent")
		expect(link.className).not.toContain("bg-sidebar-accent/80")
		expect(link.querySelector("[data-sidebar-nav-bubble]")).toBeTruthy()
		expect(link.querySelector("[data-sidebar-nav-bubble]")?.className).toContain("bg-[#1F4FB8]")
		expect(link.querySelector("[data-sidebar-nav-bubble]")?.className).toContain("dark:bg-[#3B6FD8]")
		expect(
			screen.getByRole("link", { name: "Transactions" }).getAttribute("data-active")
		).toBeNull()
	})

	it("describes each item for assistive tech and shows helper text on focus", async () => {
		const user = userEvent.setup()
		renderShell()
		const link = await screen.findByRole(
			"link",
			{ name: "Notarized" },
			{ timeout: SETTLE_TIMEOUT_MS }
		)
		expect(link.getAttribute("aria-describedby")).toBeTruthy()
		expect(document.getElementById(link.getAttribute("aria-describedby")!)?.textContent).toBe(
			"Your own documents that have been notarized."
		)
		await user.hover(link)
		await waitFor(
			() =>
				expect(screen.getAllByText("Your own documents that have been notarized.")).toHaveLength(2),
			{ timeout: SETTLE_TIMEOUT_MS }
		)
	})

	it("hides notarial book tools for lawyer accounts", async () => {
		renderShell({ role: "enp", accountRoleBadge: "lawyer" })
		const notary = await screen.findByRole(
			"group",
			{ name: "Notary work" },
			{ timeout: SETTLE_TIMEOUT_MS }
		)
		expect(within(notary).queryByRole("link", { name: "Notarial Book (ENB)" })).toBeNull()
		expect(within(notary).getByRole("link", { name: "Appointments" })).toBeTruthy()
	})
})
