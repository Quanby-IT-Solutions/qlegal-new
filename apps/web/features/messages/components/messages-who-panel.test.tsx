import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { brand } from "@/core/brand/brand"
import type { DmPeer } from "@/features/messages/api/messages.hooks"
import { ACCOUNTING_SUPPORT_TAG } from "@/features/messages/lib/support-peer-display"

import { MessagesWhoPanel } from "./messages-who-panel"

const openPeer = vi.hoisted(() => vi.fn())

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
		const support = screen.getByText(brand.supportEmail)
		expect(support.tagName).toBe("SPAN")
		expect(support).toHaveClass("text-[var(--flat-blue)]")
		expect(screen.queryByRole("link", { name: brand.supportEmail })).not.toBeInTheDocument()

		const accounting = screen.getByRole("button", { name: /Accounting/ })
		expect(accounting).toHaveAttribute("aria-current", "true")
		expect(document.body.innerHTML).not.toContain("border-l-4")

		fireEvent.click(accounting)
		expect(openPeer).toHaveBeenCalledWith("acct", "conversation-acct")
	})
})
