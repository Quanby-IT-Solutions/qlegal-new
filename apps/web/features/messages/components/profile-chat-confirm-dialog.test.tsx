import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ProfileChatConfirmDialog } from "./profile-chat-confirm-dialog"

const startConversationWithPeer = vi.fn()
const setSelectedId = vi.fn()
const push = vi.fn()
const replace = vi.fn()

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push, replace }),
	usePathname: () => "/admin/messages",
	useSearchParams: () => new URLSearchParams("with=enp_1"),
}))

vi.mock("@/features/messages/context/messages-context", () => ({
	useMessagesContext: () => ({
		profileChatPeerId: "enp_1",
		setSelectedId,
		startConversationWithPeer,
	}),
}))

vi.mock("@/features/messages/api/messages.hooks", () => ({
	useDmPeerProfileQuery: () => ({
		data: { name: "Atty. Cruz", role: "ENP", legalSpecializations: ["Family law"] },
		isLoading: false,
	}),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ data: { role: "admin" } }),
}))

vi.mock("@/features/consultation/components/consultation-profile-chat-qr", () => ({
	ConsultationProfileChatQr: () => <div>ENP QR</div>,
}))

vi.mock("@/features/auth/lib/post-login-redirect", () => ({
	consumePostLoginRedirect: vi.fn(),
}))

vi.mock("@/features/messages/components/dm-peer-chat-sheet", () => ({
	DmPeerChatSheet: (props: {
		deferCreateUntilSend?: boolean
		headerExtra?: React.ReactNode
		onSent?: (conversationId: string) => void
	}) => (
		<div>
			<p>{props.deferCreateUntilSend ? "deferred" : "immediate"}</p>
			{props.headerExtra}
			<button type="button" onClick={() => props.onSent?.("conv_1")}>
				Send message
			</button>
		</div>
	),
}))

describe("ProfileChatConfirmDialog", () => {
	beforeEach(() => {
		startConversationWithPeer.mockReset()
		setSelectedId.mockReset()
		push.mockReset()
		replace.mockReset()
		startConversationWithPeer.mockResolvedValue({ ok: true })
	})

	it("opens the floating box with history deferred and does not start a thread", () => {
		render(<ProfileChatConfirmDialog />)

		expect(screen.getByText("deferred")).toBeVisible()
		expect(screen.getByText("ENP QR")).toBeVisible()
		expect(screen.getByText("Family law")).toBeVisible()
		expect(startConversationWithPeer).not.toHaveBeenCalled()
	})

	it("lands in the role inbox thread after send", async () => {
		const user = userEvent.setup()
		render(<ProfileChatConfirmDialog />)

		await user.click(screen.getByRole("button", { name: "Send message" }))

		await waitFor(() =>
			expect(startConversationWithPeer).toHaveBeenCalledWith("enp_1", "conv_1", "profile_qr")
		)
		expect(setSelectedId).toHaveBeenCalledWith("conv_1")
		expect(replace).toHaveBeenCalledWith("/admin/messages")
		expect(push).toHaveBeenCalledWith("/admin/messages?conversation=conv_1")
	})
})
