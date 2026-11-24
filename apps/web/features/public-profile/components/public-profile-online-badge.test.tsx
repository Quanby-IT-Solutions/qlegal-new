import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
	ONLINE_REFETCH_JITTER_MS,
	ONLINE_REFETCH_MS,
	PublicProfileOnlineBadge,
} from "./public-profile-online-badge"

const online = vi.hoisted(() => vi.fn())
vi.mock("@/services/orpc/client", () => ({
	orpcClient: { publicProfile: { online } },
}))

function renderBadge() {
	const client = new QueryClient()
	return render(
		<QueryClientProvider client={client}>
			<PublicProfileOnlineBadge id="enp_1" />
		</QueryClientProvider>
	)
}

const advance = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms))
const setVisibility = (state: "visible" | "hidden") => {
	Object.defineProperty(document, "visibilityState", { configurable: true, value: state })
	document.dispatchEvent(new Event("visibilitychange"))
}

describe("PublicProfileOnlineBadge", () => {
	beforeEach(() => {
		online.mockReset()
		vi.useFakeTimers()
		setVisibility("visible")
	})
	afterEach(() => {
		vi.useRealTimers()
		vi.restoreAllMocks()
	})

	it("asks the slim online endpoint (not the whole profile) and shows Online now on yes", async () => {
		online.mockResolvedValue({ isOnline: true })
		renderBadge()
		await advance(0)
		expect(screen.getByText("Online now")).toBeInTheDocument()
		expect(online).toHaveBeenCalledWith({ id: "enp_1" })
	})

	it("announces politely: the live region is there before the badge is", async () => {
		online.mockResolvedValue({ isOnline: false })
		const { container } = renderBadge()
		const region = container.querySelector("[aria-live]")
		expect(region).toHaveAttribute("aria-live", "polite")
		await advance(0)
		expect(region).toBeEmptyDOMElement()
	})

	it("shows nothing when offline", async () => {
		online.mockResolvedValue({ isOnline: false })
		renderBadge()
		await advance(0)
		expect(screen.queryByText("Online now")).not.toBeInTheDocument()
	})

	it("hides the badge on an error, a 429 included", async () => {
		online.mockRejectedValue(Object.assign(new Error("429"), { status: 429 }))
		renderBadge()
		await advance(0)
		expect(screen.queryByText("Online now")).not.toBeInTheDocument()
	})

	it("hides a badge that was showing when the next poll fails", async () => {
		vi.spyOn(Math, "random").mockReturnValue(0)
		online.mockResolvedValueOnce({ isOnline: true })
		online.mockRejectedValue(new Error("down"))
		renderBadge()
		await advance(0)
		expect(screen.getByText("Online now")).toBeInTheDocument()
		await advance(ONLINE_REFETCH_MS)
		await advance(50)
		await advance(50)
		expect(online).toHaveBeenCalledTimes(2)
		expect(screen.queryByText("Online now")).not.toBeInTheDocument()
	})

	it("polls once a minute plus the tab's jitter: the shortest wait is the base itself", async () => {
		vi.spyOn(Math, "random").mockReturnValue(0)
		online.mockResolvedValue({ isOnline: false })
		renderBadge()
		await advance(0)
		expect(online).toHaveBeenCalledTimes(1)
		await advance(ONLINE_REFETCH_MS - 1)
		expect(online).toHaveBeenCalledTimes(1)
		await advance(1)
		expect(online).toHaveBeenCalledTimes(2)
		await advance(ONLINE_REFETCH_MS)
		expect(online).toHaveBeenCalledTimes(3)
	})

	it("the longest wait is the base plus the whole jitter, and never more", async () => {
		vi.spyOn(Math, "random").mockReturnValue(0.999999)
		online.mockResolvedValue({ isOnline: false })
		renderBadge()
		await advance(0)
		const longest = ONLINE_REFETCH_MS + ONLINE_REFETCH_JITTER_MS - 1
		await advance(longest - 1)
		expect(online).toHaveBeenCalledTimes(1)
		await advance(1)
		expect(online).toHaveBeenCalledTimes(2)
	})

	it("two badges draw different offsets, so tabs opened together do not poll in step", async () => {
		const random = vi.spyOn(Math, "random")
		online.mockResolvedValue({ isOnline: false })
		random.mockReturnValueOnce(0)
		renderBadge()
		random.mockReturnValueOnce(0.5)
		renderBadge()
		await advance(0)
		expect(online).toHaveBeenCalledTimes(2)
		await advance(ONLINE_REFETCH_MS)
		// Only the first (zero offset) has asked again.
		expect(online).toHaveBeenCalledTimes(3)
		await advance(ONLINE_REFETCH_JITTER_MS / 2)
		expect(online).toHaveBeenCalledTimes(4)
	})

	it("does not refetch while the tab is in the background", async () => {
		vi.spyOn(Math, "random").mockReturnValue(0)
		online.mockResolvedValue({ isOnline: false })
		renderBadge()
		await advance(0)
		setVisibility("hidden")
		await advance(ONLINE_REFETCH_MS * 5)
		expect(online).toHaveBeenCalledTimes(1)
		setVisibility("visible")
	})

	it("does not refetch on reconnect or window focus", async () => {
		online.mockResolvedValue({ isOnline: false })
		renderBadge()
		await advance(0)
		window.dispatchEvent(new Event("online"))
		window.dispatchEvent(new Event("focus"))
		document.dispatchEvent(new Event("visibilitychange"))
		await advance(1000)
		expect(online).toHaveBeenCalledTimes(1)
	})
})
