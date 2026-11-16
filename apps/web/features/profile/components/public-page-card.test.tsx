import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PublicPageCard } from "./public-page-card"

const toastError = vi.hoisted(() => vi.fn())
vi.mock("sonner", () => ({ toast: { error: toastError } }))
vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_APP_URL: "https://notario.test/" } }))

describe("PublicPageCard", () => {
	beforeEach(() => toastError.mockReset())

	it("shows the public URL, opens it in a new tab, and lists what is and is not shown", () => {
		render(<PublicPageCard userId="enp_1" />)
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
		await user.click(screen.getByRole("button", { name: "Copy link" }))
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
		await user.click(screen.getByRole("button", { name: "Copy link" }))
		expect(toastError).toHaveBeenCalledWith("Couldn't copy. Select the link and copy it manually.")
		expect(screen.getByRole("button", { name: "Copy link" })).toBeInTheDocument()
	})
})
