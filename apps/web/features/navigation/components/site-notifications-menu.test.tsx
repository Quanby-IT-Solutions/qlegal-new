import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { SiteNotificationItem } from "@/features/navigation/api/use-site-notifications"
import {
	KIND_STYLES,
	notificationUnreadRowClassName,
	SiteNotificationsMenu,
} from "@/features/navigation/components/site-notifications-menu"
import { EMPTY_READ_STATE } from "@/features/navigation/lib/notification-read-state"

const now = Date.now()

const notifications: SiteNotificationItem[] = [
	{
		id: "pay-1",
		kind: "payment",
		title: "Payment received",
		body: "Maria Santos · Affidavit of Loss",
		time: "12 minutes ago",
		href: "/billing-statements",
		urgency: "info",
		sortAt: now,
	},
	{
		id: "msg-1",
		kind: "message",
		title: "New message from Atty. Recososa",
		body: "Please review the draft.",
		time: "1 hour ago",
		href: "/qchat",
		urgency: "info",
		sortAt: now - 3_600_000,
	},
	{
		id: "up-1",
		kind: "upload",
		title: "New upload to claim",
		body: "Juan Dela Cruz · SPA",
		time: "1 day ago",
		href: "/available-documents",
		urgency: "accent",
		sortAt: 0,
	},
	{
		id: "inv-1",
		kind: "invite",
		title: "You're invited to sign",
		body: "Deed of Sale · as witness",
		time: "2 hours ago",
		href: "/transactions",
		urgency: "critical",
		sortAt: now - 7_200_000,
	},
]

vi.mock("@/features/messages/api/messages.hooks", () => ({
	useMarkConversationReadMutation: () => ({
		mutate: vi.fn(),
		mutateAsync: vi.fn(),
		isPending: false,
	}),
}))

vi.mock("@/features/navigation/api/notification-read-state.hooks", () => ({
	useNotificationReadStateQuery: () => ({ data: EMPTY_READ_STATE }),
	useMarkNotificationReadMutation: () => ({ mutate: vi.fn() }),
	useMarkAllNotificationsReadMutation: () => ({ mutate: vi.fn() }),
}))

vi.mock("@/features/navigation/api/use-site-notifications", () => ({
	useSiteNotifications: () => ({
		notifications,
		userId: "user-1",
		isLoading: false,
	}),
}))

describe("notification kind and unread styles", () => {
	it("uses per-type icon inks and soft tints in light and dark", () => {
		expect(KIND_STYLES.payment.tile).toContain("text-[#1E7B34]")
		expect(KIND_STYLES.payment.tile).toContain("bg-[#E8F6EC]")
		expect(KIND_STYLES.payment.tile).toContain("dark:text-[#7FD4A0]")
		expect(KIND_STYLES.payment.tile).toContain("dark:bg-[#7FD4A0]/16")
		expect(KIND_STYLES.upload.tile).toContain("text-[#8A5A00]")
		expect(KIND_STYLES.upload.tile).toContain("bg-[#F8F0E0]")
		expect(KIND_STYLES.upload.tile).toContain("dark:text-[#E2B657]")
		expect(KIND_STYLES.upload.tile).toContain("dark:bg-[#E2B657]/16")
		expect(KIND_STYLES.invite.tile).toContain("text-[#5A3A9E]")
		expect(KIND_STYLES.invite.tile).toContain("bg-[#F3EFFB]")
		expect(KIND_STYLES.invite.tile).toContain("dark:text-[#B9A5F0]")
		expect(KIND_STYLES.invite.tile).toContain("dark:bg-[#B9A5F0]/16")
		expect(KIND_STYLES.invite.tile).not.toContain("teal")
		expect(KIND_STYLES.message.tile).toContain("text-[#1F4FB8]")
		expect(KIND_STYLES.message.tile).toContain("bg-[#EDF3FE]")
		expect(KIND_STYLES.message.tile).toContain("dark:text-[#8FB4F5]")
		expect(KIND_STYLES.message.tile).toContain("dark:bg-[#8FB4F5]/16")
		expect(notificationUnreadRowClassName).toBe("bg-[#EDF3FE] dark:bg-[#182D5E]")
	})

	it("tints unread rows and leaves read rows plain", async () => {
		const user = userEvent.setup()
		render(<SiteNotificationsMenu />)
		await user.click(screen.getByRole("button", { name: /notifications/i }))

		const unreadPayment = screen.getByRole("link", { name: /payment received/i })
		expect(unreadPayment.className).toContain("bg-[#EDF3FE]")
		expect(unreadPayment.className).toContain("dark:bg-[#182D5E]")
		expect(screen.getByText("Payment received").className).toContain("font-semibold")

		const readUpload = screen.getByRole("link", { name: /new upload to claim/i })
		expect(readUpload.className).not.toContain("bg-[#EDF3FE]")
		expect(readUpload.className).not.toContain("dark:bg-[#182D5E]")
		expect(screen.getByText("New upload to claim").className).toContain("font-medium")
		expect(screen.getByText("New upload to claim").className).not.toContain("font-semibold")
	})
})
