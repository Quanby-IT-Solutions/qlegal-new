import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { SessionChatMessage } from "@repo/contracts"

import { SessionChatPanel } from "./session-chat-panel"

vi.mock("../../api/meeting.hooks", () => ({
	useSendSessionChatMutation: () => ({
		mutate: vi.fn(),
		isPending: false,
	}),
}))

vi.mock("@/core/hooks/use-filter-terms", () => ({
	useFilterTerms: () => ({ data: [] }),
}))

describe("SessionChatPanel", () => {
	it("keeps the message list readable with a pinned composer", () => {
		const messages: SessionChatMessage[] = [
			{
				id: "m1",
				sessionRoomId: "room-1",
				senderUserId: "client-1",
				senderName: "Client",
				body: "hello",
				createdAt: "2026-11-13T00:00:00.000Z",
			},
		]
		render(
			<SessionChatPanel
				sessionRoomId="room-1"
				selfDisplayHint="Notary"
				isLoading={false}
				messages={messages}
			/>
		)

		expect(screen.getByText("Meeting log")).toBeVisible()
		expect(screen.getByText("hello")).toBeVisible()
		const list = screen.getByText("hello").closest(".overflow-y-auto")
		expect(list).toHaveClass("min-h-[12rem]", "flex-1", "overflow-y-auto")
		expect(screen.getByPlaceholderText(/type a message/i)).toBeVisible()
		expect(screen.getByRole("button", { name: "Send" })).toBeVisible()
		const card = screen.getByText("Meeting log").closest("[data-slot='card']")
		expect(card).toHaveClass("min-h-[20rem]", "lg:min-h-0")
	})
})
