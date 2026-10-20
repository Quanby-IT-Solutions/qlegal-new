import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { DmPeerUnreadBadge } from "./dm-peer-unread-badge"

let unread = 0
const useUnreadForPeer = vi.fn((_peerUserId: string | null | undefined) => unread)

vi.mock("@/features/messages/api/messages.hooks", () => ({
	useUnreadForPeer: (peerUserId: string | null | undefined) => useUnreadForPeer(peerUserId),
}))

describe("DmPeerUnreadBadge", () => {
	beforeEach(() => {
		unread = 0
		useUnreadForPeer.mockClear()
	})

	it("renders nothing when the thread is read", () => {
		const { container } = render(<DmPeerUnreadBadge peerUserId="enp_1" />)
		expect(container).toBeEmptyDOMElement()
		expect(useUnreadForPeer).toHaveBeenCalledWith("enp_1")
	})

	it("shows the unread count for the peer", () => {
		unread = 3
		render(<DmPeerUnreadBadge peerUserId="enp_1" />)
		expect(screen.getByTestId("dm-peer-unread-badge")).toHaveTextContent("3")
		expect(screen.getByText("3 unread messages")).toBeInTheDocument()
	})

	it("caps the count at 9+", () => {
		unread = 12
		render(<DmPeerUnreadBadge peerUserId="enp_1" />)
		expect(screen.getByText("9+")).toBeInTheDocument()
		expect(screen.getByText("12 unread messages")).toBeInTheDocument()
	})
})
