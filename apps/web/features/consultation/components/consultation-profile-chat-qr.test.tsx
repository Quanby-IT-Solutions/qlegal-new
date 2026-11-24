import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ConsultationProfileChatQr } from "./consultation-profile-chat-qr"

const push = vi.fn()
const toDataURL = vi.fn(() => Promise.resolve("data:image/png;base64,qr"))
const sessionState = vi.hoisted(() => ({ user: null as { id: string } | null }))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push }),
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: {
		useSession: () => ({ data: sessionState.user ? { user: sessionState.user } : null }),
	},
}))

vi.mock("qrcode", () => ({
	default: { toDataURL: (...args: unknown[]) => toDataURL(...args) },
}))

describe("ConsultationProfileChatQr", () => {
	beforeEach(() => {
		push.mockReset()
		toDataURL.mockClear()
		sessionState.user = null
	})

	it("encodes the public profile URL in the QR (not the chat login redirect)", async () => {
		render(<ConsultationProfileChatQr userId="enp_1" name="Atty. Cruz" purpose="notarization" />)

		await waitFor(() => {
			expect(toDataURL).toHaveBeenCalledWith(
				`${window.location.origin}/u/enp_1`,
				expect.objectContaining({ margin: 1, width: 160 })
			)
		})
	})

	it("sends a guest to sign-in and back to this professional's card", async () => {
		const user = userEvent.setup()
		const onChat = vi.fn()
		render(<ConsultationProfileChatQr userId="enp_1" name="Atty. Cruz" onChat={onChat} />)

		await user.click(screen.getByRole("button", { name: "Chat with me" }))

		expect(push).toHaveBeenCalledWith("/login?redirect=%2Fconsultation%3Fchat%3Denp_1")
		expect(onChat).not.toHaveBeenCalled()
	})

	it("keeps the notarization purpose on the sign-in return path", async () => {
		const user = userEvent.setup()
		render(<ConsultationProfileChatQr userId="enp_1" name="Atty. Cruz" purpose="notarization" />)

		await user.click(screen.getByRole("button", { name: "Chat with me" }))

		expect(push).toHaveBeenCalledWith(
			"/login?redirect=%2Fconsultation%3Fpurpose%3Dnotarization%26chat%3Denp_1"
		)
	})

	it("opens the chat in place once signed in", async () => {
		sessionState.user = { id: "client_1" }
		const user = userEvent.setup()
		const onChat = vi.fn()
		render(<ConsultationProfileChatQr userId="enp_1" name="Atty. Cruz" onChat={onChat} />)

		await user.click(screen.getByRole("button", { name: "Chat with me" }))

		expect(onChat).toHaveBeenCalledTimes(1)
		expect(push).not.toHaveBeenCalled()
	})
})
