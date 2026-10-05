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
	it("shows the commissioning details, images, and official resources", () => {
		render(<EnsCommissionAnnouncement isLoggedIn={false} />)

		expect(
			screen.getByRole("heading", {
				name: "SCP is now accepting Electronic Notary Commission Applications",
			})
		).toBeInTheDocument()
		expect(
			screen.getByText(
				"Calling all Philippine lawyers! Applications for Electronic Notary Public (ENP) commissions are now open through the Supreme Court’s Electronic Notary Services. Complete the requirements, assessment, and virtual summary hearing to qualify for a two-year Electronic Notary Commission."
			)
		).toBeInTheDocument()
		expect(
			screen.getByText("Ready to go digital? Apply and become an Electronic Notary Public.")
		).toBeInTheDocument()
		expect(screen.getByRole("img", { name: /supreme court explanation/i })).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /ens microsite/i })).toHaveAttribute(
			"href",
			"https://sc.judiciary.gov.ph/enotary-services/"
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
			"https://sc.judiciary.gov.ph/enotary-services/enotarization-rules/"
		)
		expect(screen.getByRole("link", { name: /original facebook post/i })).toHaveAttribute(
			"href",
			"https://www.facebook.com/share/p/1GHaTh6BD8/"
		)
		expect(screen.getByRole("link", { name: /apply as an enp/i })).toHaveAttribute(
			"href",
			"/enp-commission-application"
		)
	})

	it("changes images with controls and keeps the public guide CTA when signed in", async () => {
		const user = userEvent.setup()
		render(<EnsCommissionAnnouncement isLoggedIn />)

		expect(screen.getByRole("link", { name: /apply as an enp/i })).toHaveAttribute(
			"href",
			"/enp-commission-application"
		)
		await user.click(screen.getByRole("button", { name: /next announcement graphic/i }))
		expect(screen.getByRole("img", { name: /required documents/i })).toBeInTheDocument()
	})
})
