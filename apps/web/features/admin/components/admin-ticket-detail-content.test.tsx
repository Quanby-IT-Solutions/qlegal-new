import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { AdminTicketDetailContent } from "./admin-ticket-detail-content"

const routerPush = vi.hoisted(() => vi.fn())
const openConversation = vi.hoisted(() => vi.fn().mockResolvedValue({ id: "conversation-1" }))
const resolvePeerByEmail = vi.hoisted(() => vi.fn())
const ticketAuthor = vi.hoisted(() => ({ id: "client-1" as string | null }))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: routerPush }),
}))

vi.mock("@/features/admin/api/admin.hooks", () => ({
	useAdminTicketQuery: () => ({
		isPending: false,
		isError: false,
		data: {
			id: 42,
			ticketCode: "TECH-42-TICKET",
			category: "technical",
			name: "Ada Lovelace",
			email: "ada@example.test",
			subject: "Account access",
			priority: "medium",
			concern: "I need help accessing my account.",
			status: "received",
			authorId: ticketAuthor.id,
			firstViewedAt: null,
			firstViewedByUserId: null,
			isUnread: false,
			createdAt: "2026-09-01T10:00:00.000Z",
			updatedAt: "2026-09-02T10:00:00.000Z",
		},
	}),
	useAdminTicketAuditsQuery: () => ({ data: [], isError: false }),
	useMarkAdminTicketViewedMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
	useUpdateAdminTicketStatusMutation: () => ({
		isPending: false,
		isError: false,
		isSuccess: false,
		mutateAsync: vi.fn(),
	}),
}))

vi.mock("@/features/messages/api/messages.hooks", () => ({
	useOpenDmConversationMutation: () => ({ isPending: false, mutateAsync: openConversation }),
	useResolveDmPeerByEmailMutation: () => ({
		isPending: false,
		mutateAsync: resolvePeerByEmail,
	}),
}))

describe("AdminTicketDetailContent support handoff", () => {
	afterEach(() => {
		ticketAuthor.id = "client-1"
	})

	it("opens the ticket owner's conversation in the admin inbox with the linked ticket draft", async () => {
		routerPush.mockReset()
		openConversation.mockClear()
		resolvePeerByEmail.mockClear()
		render(<AdminTicketDetailContent ticketId={42} />)

		const user = userEvent.setup()
		await user.click(screen.getByRole("button", { name: "Message user" }))

		expect(openConversation).toHaveBeenCalledWith("client-1")
		expect(resolvePeerByEmail).not.toHaveBeenCalled()
		expect(routerPush).toHaveBeenCalledTimes(1)
		const href = routerPush.mock.calls[0]?.[0] as string
		const url = new URL(href, "https://qlegal.test")
		expect(url.pathname).toBe("/admin/messages")
		expect(url.searchParams.get("conversation")).toBe("conversation-1")
		expect(url.searchParams.get("ticketId")).toBe("42")
		expect(url.searchParams.get("ticketStatus")).toBe("received")
		expect(url.searchParams.get("draft")).toContain("Account access")
	})

	it("does not link an anonymous ticket when its email resolves to an account", async () => {
		ticketAuthor.id = null
		routerPush.mockReset()
		openConversation.mockClear()
		resolvePeerByEmail.mockResolvedValue({ id: "client-2" })
		render(<AdminTicketDetailContent ticketId={42} />)

		const user = userEvent.setup()
		await user.click(screen.getByRole("button", { name: "Message user" }))

		expect(openConversation).toHaveBeenCalledWith("client-2")
		const href = routerPush.mock.calls[0]?.[0] as string
		const url = new URL(href, "https://qlegal.test")
		expect(url.searchParams.get("conversation")).toBe("conversation-1")
		expect(url.searchParams.get("ticketId")).toBeNull()
		expect(url.searchParams.get("statusTicketId")).toBe("42")
		expect(url.searchParams.get("ticketStatus")).toBe("received")
	})
})
