import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PublicProfileActions } from "./public-profile-actions"

const push = vi.fn()
const consumeIntent = vi.fn()
const intentState = vi.hoisted(() => ({
	intent: null as null | { action: "message" | "book"; purpose: null; slot: null },
}))

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }))
vi.mock("./public-profile-intent-provider", () => ({
	usePublicProfileIntent: () => ({ intent: intentState.intent, consumeIntent }),
}))
vi.mock("@/features/consultation/components/consultation-chat-dialog", () => ({
	ConsultationChatDialog: ({
		peer,
		onClose,
	}: {
		peer: { id: string; name: string; kind: string } | null
		onClose: () => void
	}) =>
		peer ? (
			<div role="dialog" aria-label="chat">
				{peer.id}|{peer.name}|{peer.kind}
				<button onClick={onClose}>close chat</button>
			</div>
		) : null,
}))

const profile = { id: "enp_1", displayName: "Atty. Ana Cruz", kind: "enp" as const }

describe("PublicProfileActions", () => {
	beforeEach(() => {
		push.mockReset()
		consumeIntent.mockReset()
		intentState.intent = null
	})

	it("shows a labelled Message button and a Book now link", () => {
		render(<PublicProfileActions profile={profile} isLoggedIn isOwner={false} />)
		expect(screen.getByRole("button", { name: "Message Atty. Ana Cruz" })).toHaveTextContent(
			"Message"
		)
		expect(screen.getByRole("link", { name: "Book now" })).toHaveAttribute("href", "#book")
	})

	it("is hidden on your own profile", () => {
		const { container } = render(<PublicProfileActions profile={profile} isLoggedIn isOwner />)
		expect(container).toBeEmptyDOMElement()
	})

	it("sends a guest to sign-in with the return path, without opening the chat", async () => {
		const user = userEvent.setup()
		render(<PublicProfileActions profile={profile} isLoggedIn={false} isOwner={false} />)
		await user.click(screen.getByRole("button", { name: /Message/ }))
		expect(push).toHaveBeenCalledWith("/login?redirect=%2Fu%2Fenp_1%3Faction%3Dmessage")
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
	})

	it("opens the chat in place for a signed-in viewer and closes it again", async () => {
		const user = userEvent.setup()
		render(<PublicProfileActions profile={profile} isLoggedIn isOwner={false} />)
		await user.click(screen.getByRole("button", { name: /Message/ }))
		expect(screen.getByRole("dialog", { name: "chat" })).toHaveTextContent(
			"enp_1|Atty. Ana Cruz|enp"
		)
		expect(push).not.toHaveBeenCalled()
		await user.click(screen.getByText("close chat"))
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
	})

	it("passes a lawyer's kind to the chat", async () => {
		const user = userEvent.setup()
		render(
			<PublicProfileActions profile={{ ...profile, kind: "lawyer" }} isLoggedIn isOwner={false} />
		)
		await user.click(screen.getByRole("button", { name: /Message/ }))
		expect(screen.getByRole("dialog")).toHaveTextContent("|lawyer")
	})

	it("reopens the chat once after sign-in (?action=message) and consumes the intent", async () => {
		intentState.intent = { action: "message", purpose: null, slot: null }
		render(<PublicProfileActions profile={profile} isLoggedIn isOwner={false} />)
		await waitFor(() => expect(screen.getByRole("dialog", { name: "chat" })).toBeInTheDocument())
		expect(consumeIntent).toHaveBeenCalledTimes(1)
	})

	it("does not open the chat for the owner even if an intent arrives", () => {
		intentState.intent = { action: "message", purpose: null, slot: null }
		render(<PublicProfileActions profile={profile} isLoggedIn isOwner />)
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
	})

	it("ignores a book intent", () => {
		intentState.intent = { action: "book", purpose: null, slot: null }
		render(<PublicProfileActions profile={profile} isLoggedIn isOwner={false} />)
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
		expect(consumeIntent).not.toHaveBeenCalled()
	})
})
