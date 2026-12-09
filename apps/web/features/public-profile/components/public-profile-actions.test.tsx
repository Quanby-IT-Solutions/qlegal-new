import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PublicProfileActions } from "./public-profile-actions"

const push = vi.fn()
const consumeIntent = vi.fn()
const mocks = vi.hoisted(() => ({
	savePostLoginRedirect: vi.fn(),
	intent: null as null | { action: "message" | "book"; purpose: null; slot: null },
	me: {
		data: {
			role: "client" as const,
			termsAcceptedAt: "2026-01-01T00:00:00.000Z" as string | null,
			identityStatus: "verified" as "verified" | "unverified",
		} as {
			role: "client"
			termsAcceptedAt: string | null
			identityStatus: "verified" | "unverified"
		} | null,
		isLoading: false,
		isPending: false,
	},
}))

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }))
vi.mock("./public-profile-intent-provider", () => ({
	usePublicProfileIntent: () => ({ intent: mocks.intent, consumeIntent }),
}))
vi.mock("@/features/auth/lib/post-login-redirect", () => ({
	savePostLoginRedirect: mocks.savePostLoginRedirect,
}))
vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: mocks.me.data,
		isLoading: mocks.me.isLoading,
		isPending: mocks.me.isPending,
	}),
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
		mocks.savePostLoginRedirect.mockReset()
		mocks.intent = null
		mocks.me.data = {
			role: "client",
			termsAcceptedAt: "2026-01-01T00:00:00.000Z",
			identityStatus: "verified",
		}
		mocks.me.isLoading = false
		mocks.me.isPending = false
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

	it("sends a signed-in viewer who still needs terms to /platform-entry", async () => {
		mocks.me.data = {
			role: "client",
			termsAcceptedAt: null,
			identityStatus: "unverified",
		}
		const user = userEvent.setup()
		render(<PublicProfileActions profile={profile} isLoggedIn isOwner={false} />)
		await user.click(screen.getByRole("button", { name: /Message/ }))
		expect(mocks.savePostLoginRedirect).toHaveBeenCalledWith("/u/enp_1?action=message")
		expect(push).toHaveBeenCalledWith("/platform-entry")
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
		mocks.intent = { action: "message", purpose: null, slot: null }
		render(<PublicProfileActions profile={profile} isLoggedIn isOwner={false} />)
		await waitFor(() => expect(screen.getByRole("dialog", { name: "chat" })).toBeInTheDocument())
		expect(consumeIntent).toHaveBeenCalledTimes(1)
	})

	it("sends ?action=message reopen through /platform-entry when terms are incomplete", async () => {
		mocks.me.data = {
			role: "client",
			termsAcceptedAt: null,
			identityStatus: "unverified",
		}
		mocks.intent = { action: "message", purpose: null, slot: null }
		render(<PublicProfileActions profile={profile} isLoggedIn isOwner={false} />)
		await waitFor(() => expect(push).toHaveBeenCalledWith("/platform-entry"))
		expect(mocks.savePostLoginRedirect).toHaveBeenCalledWith("/u/enp_1?action=message")
		expect(consumeIntent).toHaveBeenCalledTimes(1)
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
	})

	it("waits for profile/me before reopening chat from ?action=message", () => {
		mocks.me.isLoading = true
		mocks.me.isPending = true
		mocks.me.data = null
		mocks.intent = { action: "message", purpose: null, slot: null }
		render(<PublicProfileActions profile={profile} isLoggedIn isOwner={false} />)
		expect(consumeIntent).not.toHaveBeenCalled()
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
		expect(push).not.toHaveBeenCalled()
	})

	it("does not open the chat for the owner even if an intent arrives", () => {
		mocks.intent = { action: "message", purpose: null, slot: null }
		render(<PublicProfileActions profile={profile} isLoggedIn isOwner />)
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
	})

	it("ignores a book intent", () => {
		mocks.intent = { action: "book", purpose: null, slot: null }
		render(<PublicProfileActions profile={profile} isLoggedIn isOwner={false} />)
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
		expect(consumeIntent).not.toHaveBeenCalled()
	})
})
