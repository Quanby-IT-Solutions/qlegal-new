import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PublicProfileOnlineBadge } from "./public-profile-online-badge"

const getPublicProfile = vi.hoisted(() => vi.fn())
vi.mock("@/services/orpc/client", () => ({
	orpcClient: { publicProfile: { get: getPublicProfile } },
}))

function renderBadge() {
	const client = new QueryClient()
	return render(
		<QueryClientProvider client={client}>
			<PublicProfileOnlineBadge id="enp_1" />
		</QueryClientProvider>
	)
}

describe("PublicProfileOnlineBadge", () => {
	beforeEach(() => {
		getPublicProfile.mockReset()
	})

	it("asks the public endpoint live and shows Online now when the answer is yes", async () => {
		getPublicProfile.mockResolvedValue({ id: "enp_1", isOnline: true })
		renderBadge()
		expect(await screen.findByText("Online now")).toBeInTheDocument()
		expect(getPublicProfile).toHaveBeenCalledWith({ id: "enp_1" })
	})

	it("shows nothing when they are offline", async () => {
		getPublicProfile.mockResolvedValue({ id: "enp_1", isOnline: false })
		const { container } = renderBadge()
		await waitFor(() => expect(getPublicProfile).toHaveBeenCalled())
		expect(container).toBeEmptyDOMElement()
	})

	it("shows nothing while loading and when the request fails", async () => {
		getPublicProfile.mockRejectedValue(
			Object.assign(new Error("429"), { code: "TOO_MANY_REQUESTS", status: 429 })
		)
		const { container } = renderBadge()
		expect(container).toBeEmptyDOMElement()
		await waitFor(() => expect(getPublicProfile).toHaveBeenCalled())
		expect(screen.queryByText("Online now")).not.toBeInTheDocument()
	})
})
