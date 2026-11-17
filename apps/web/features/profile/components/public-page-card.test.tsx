import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render as rtlRender, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PublicPageCard } from "./public-page-card"

const toastError = vi.hoisted(() => vi.fn())
const getPublicProfile = vi.hoisted(() => vi.fn())
vi.mock("sonner", () => ({ toast: { error: toastError } }))
vi.mock("@/services/orpc/client", () => ({
	orpcClient: { publicProfile: { get: getPublicProfile } },
}))
vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_APP_URL: "https://notario.test/" } }))

function render(ui: React.ReactElement) {
	const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } })
	return rtlRender(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

const PROFILE = { id: "enp_1", displayName: "Atty. Ana Cruz" }

describe("PublicPageCard", () => {
	beforeEach(() => {
		toastError.mockReset()
		getPublicProfile.mockReset()
		getPublicProfile.mockResolvedValue(PROFILE)
	})

	it("shows the public URL, opens it in a new tab, and lists what is and is not shown", async () => {
		render(<PublicPageCard userId="enp_1" />)
		await screen.findByText("https://notario.test/u/enp_1")
		expect(screen.getByText("https://notario.test/u/enp_1")).toBeInTheDocument()
		const view = screen.getByRole("link", { name: /View/ })
		expect(view).toHaveAttribute("href", "/u/enp_1")
		expect(view).toHaveAttribute("target", "_blank")
		expect(view.getAttribute("rel")).toContain("noopener")
		expect(screen.getByText("Commission number")).toBeInTheDocument()
		expect(screen.getByText("Never shown")).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Edit your bio and services" })).toHaveAttribute(
			"href",
			"#profile-bionote"
		)
	})

	it("copies the link and says so, politely", async () => {
		const user = userEvent.setup()
		const writeText = vi.fn().mockResolvedValue(undefined)
		Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } })
		render(<PublicPageCard userId="enp_1" />)
		await user.click(await screen.findByRole("button", { name: "Copy link" }))
		expect(writeText).toHaveBeenCalledWith("https://notario.test/u/enp_1")
		expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument()
		expect(screen.getByText("Link copied to clipboard")).toBeInTheDocument()
	})

	it("tells the user to copy by hand when the clipboard refuses", async () => {
		const user = userEvent.setup()
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
		})
		render(<PublicPageCard userId="enp_1" />)
		await user.click(await screen.findByRole("button", { name: "Copy link" }))
		expect(toastError).toHaveBeenCalledWith("Couldn't copy. Select the link and copy it manually.")
		expect(screen.getByRole("button", { name: "Copy link" })).toBeInTheDocument()
	})

	describe("only for a professional whose public page exists", () => {
		it("asks the public endpoint about this user's own id", async () => {
			render(<PublicPageCard userId="enp_1" />)
			await screen.findByRole("region", { name: "Public page" })
			expect(getPublicProfile).toHaveBeenCalledWith({ id: "enp_1" })
		})

		it("shows View for an ENP who is a firm member on a personal org, because their page is a 200", async () => {
			// The endpoint answers 200 for them (firm_sub_org_id is not part of the rule), so the
			// card follows the endpoint and adds no firm check of its own.
			getPublicProfile.mockResolvedValue({
				id: "firm_member_enp",
				displayName: "Atty. Firm Member",
			})
			render(<PublicPageCard userId="firm_member_enp" />)
			expect(await screen.findByRole("link", { name: /View/ })).toHaveAttribute(
				"href",
				"/u/firm_member_enp"
			)
			expect(getPublicProfile).toHaveBeenCalledWith({ id: "firm_member_enp" })
		})

		it("renders nothing while the check is in flight", () => {
			getPublicProfile.mockReturnValue(new Promise(() => undefined))
			const { container } = render(<PublicPageCard userId="enp_1" />)
			expect(container).toBeEmptyDOMElement()
		})

		it.each([
			[
				"an ENP whose own sub-org is a firm, or an incomplete course (the page is a 404)",
				{ code: "NOT_FOUND", status: 404 },
			],
			["a rate limit", { code: "TOO_MANY_REQUESTS", status: 429 }],
			["a network error", new Error("fetch failed")],
		])("renders nothing for %s, so View never leads to a 404", async (_label, error) => {
			getPublicProfile.mockRejectedValue(error)
			const { container } = render(<PublicPageCard userId="firm_enp_1" />)
			await waitFor(() => expect(getPublicProfile).toHaveBeenCalled())
			await waitFor(() => expect(container).toBeEmptyDOMElement())
			expect(screen.queryByRole("link", { name: /View/ })).not.toBeInTheDocument()
			expect(screen.queryByText("Copy link")).not.toBeInTheDocument()
		})
	})
})
