import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { EnsCommissionAnnouncement } from "./ens-commission-announcement"

vi.mock("next/image", async () => {
	const React = await import("react")
	return {
		default: ({ alt, src, ...props }: { alt: string; src: string }) =>
			React.createElement("img", { alt, src, ...props }),
	}
})

describe("EnsCommissionAnnouncement", () => {
	it("shows the eNotarization launch details, images, and official resources", () => {
		render(<EnsCommissionAnnouncement isLoggedIn={false} />)

		expect(
			screen.getByRole("heading", {
				name: /electronic notarization \(enotarization\) is coming soon!/i,
			})
		).toBeInTheDocument()
		expect(screen.getByText(/october 19, 2026/i)).toBeInTheDocument()
		expect(
			screen.getByRole("img", {
				name: /electronic notarization official launch on october 19, 2026/i,
			})
		).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /ens microsite/i })).toHaveAttribute(
			"href",
			"https://sc.judiciary.gov.ph/enotarization/"
		)
		expect(screen.getByRole("link", { name: /ens microsite/i })).toHaveAttribute("target", "_blank")
		expect(screen.getByRole("link", { name: /ens microsite/i })).toHaveAttribute(
			"rel",
			"noopener noreferrer"
		)
		expect(screen.getByRole("link", { name: /ens helpdesk/i })).toHaveAttribute(
			"href",
			"https://tinyurl.com/ENSHelpdeskForm"
		)
		expect(screen.getByRole("link", { name: /read the rules/i })).toHaveAttribute(
			"href",
			"https://tinyurl.com/RulesOnElectronicNotarization"
		)
	})

	it("changes images with carousel controls", async () => {
		const user = userEvent.setup()
		render(<EnsCommissionAnnouncement isLoggedIn />)

		await user.click(screen.getByRole("button", { name: /next announcement graphic/i }))
		expect(screen.getByRole("img", { name: /supreme court explanation/i })).toBeInTheDocument()
	})
})
