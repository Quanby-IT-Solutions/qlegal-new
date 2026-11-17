import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { brand } from "@/core/brand/brand"
import type { DmPeer } from "@/features/messages/api/messages.hooks"
import {
	ACCOUNTING_SUPPORT_DISPLAY_NAME,
	ACCOUNTING_SUPPORT_TAG,
	ENA_SUPPORT_DISPLAY_NAME,
	QUANBY_TECH_SUPPORT_DISPLAY_NAME,
	SALES_SUPPORT_DISPLAY_NAME,
} from "@/features/messages/lib/support-peer-display"

import { MessagesWhoPanel } from "./messages-who-panel"

const openPeer = vi.hoisted(() => vi.fn())
const viewer = vi.hoisted(() => ({ role: "lawyer" as string | undefined }))

const peers: DmPeer[] = [
	{
		id: "acct",
		name: "Ava Santos",
		email: "ava@example.com",
		isVerified: true,
		existingConversationId: "conversation-acct",
		supportTag: ACCOUNTING_SUPPORT_TAG,
	},
]

vi.mock("@/features/messages/api/messages.hooks", () => ({
	useSupportPeersQuery: () => ({ data: peers }),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: viewer.role === undefined ? undefined : { role: viewer.role },
	}),
}))

vi.mock("@/features/messages/context/messages-context", () => ({
	useMessagesContext: () => ({
		startConversationWithPeer: openPeer,
		selectedConversation: {
			id: "conversation-acct",
			participantIds: ["client-1", "acct"],
			participantSupportTags: [null, ACCOUNTING_SUPPORT_TAG],
		},
		userId: "client-1",
	}),
}))

describe("Messages directory cards", () => {
	beforeEach(() => {
		viewer.role = "lawyer"
	})

	it("keeps the desk and tip copy and marks the open desk", () => {
		render(<MessagesWhoPanel />)

		expect(screen.getByRole("heading", { name: "Who can you message?" })).toBeVisible()
		expect(screen.getByText("Platform, account, and technical help.")).toBeVisible()
		expect(screen.getByText("Billing, payments, and refunds.")).toBeVisible()
		expect(screen.getByText("Enterprise plans and onboarding.")).toBeVisible()
		expect(screen.getByText("Notarial administration and legal process.")).toBeVisible()
		expect(
			screen.getByText(
				"Clients reach this desk through their ENP. ENPs and staff can message it directly."
			)
		).toBeVisible()
		expect(screen.getByRole("heading", { name: "Tips for a better experience" })).toBeVisible()
		expect(screen.getByText("Select the correct person to message.")).toBeVisible()
		expect(screen.getByText("Provide clear details and attach your files if needed.")).toBeVisible()
		expect(
			screen.getByText("You will receive a notification when there is a new message.")
		).toBeVisible()
		expect(screen.getByText(/For urgent concerns, you can also contact/)).toBeVisible()
		const support = screen.getByRole("link", { name: brand.supportEmail })
		expect(support).toHaveAttribute("href", `mailto:${brand.supportEmail}`)
		expect(support).toHaveClass("text-[var(--flat-blue)]")

		const accounting = screen.getByRole("button", { name: /Accounting/ })
		expect(accounting).toHaveAttribute("aria-current", "true")
		expect(document.body.innerHTML).not.toContain("border-l-4")

		fireEvent.click(accounting)
		expect(openPeer).toHaveBeenCalledWith("acct", "conversation-acct")
	})

	it("shows a client the chat-list desk names and the notary note", () => {
		viewer.role = "client"
		render(<MessagesWhoPanel />)

		for (const name of [
			QUANBY_TECH_SUPPORT_DISPLAY_NAME,
			ACCOUNTING_SUPPORT_DISPLAY_NAME,
			SALES_SUPPORT_DISPLAY_NAME,
			ENA_SUPPORT_DISPLAY_NAME,
		]) {
			expect(screen.getByText(name)).toBeVisible()
		}
		for (const old of ["Super Admin", "Notary Admin", "Accounting", "Sales"]) {
			expect(screen.queryByText(old, { exact: true })).not.toBeInTheDocument()
		}
		expect(screen.getByText("This desk is reached through your notary.")).toBeVisible()
		expect(screen.queryByText(/Clients reach this desk through their ENP/)).not.toBeInTheDocument()
	})

	it("shows no staff/ENP sentence while the viewer's role is loading", () => {
		viewer.role = undefined
		render(<MessagesWhoPanel />)

		expect(screen.getByText(ENA_SUPPORT_DISPLAY_NAME)).toBeVisible()
		expect(screen.queryByText(/Clients reach this desk through their ENP/)).not.toBeInTheDocument()
		expect(screen.queryByText("This desk is reached through your notary.")).not.toBeInTheDocument()
		// Desks without a client-only note keep their neutral empty line.
		expect(
			screen.getAllByText("No one is available in this desk right now.").length
		).toBeGreaterThan(0)
	})
})
