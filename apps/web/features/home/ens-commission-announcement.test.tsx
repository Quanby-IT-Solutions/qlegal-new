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
	it("shows commission application details, images, and official resources", () => {
		render(<EnsCommissionAnnouncement isLoggedIn={false} />)

		expect(
			screen.getByRole("heading", {
				name: /scp is now accepting electronic notary commission applications/i,
			})
		).toBeInTheDocument()
		expect(screen.getByText(/calling all philippine lawyers/i)).toBeInTheDocument()
		expect(
			screen.getByRole("img", {
				name: /supreme court explanation of an electronic notary public/i,
			})
		).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /apply as an enp/i })).toHaveAttribute(
			"href",
			"/enp-commission-application"
		)
		expect(screen.getByRole("link", { name: /original facebook post/i })).toHaveAttribute(
			"target",
			"_blank"
		)
		expect(screen.getByRole("link", { name: /ens microsite/i })).toHaveAttribute(
			"href",
			"https://sc.judiciary.gov.ph/enotarization/"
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

		expect(screen.getByRole("button", { name: /previous announcement graphic/i })).toBeEnabled()
		const next = screen.getByRole("button", { name: /next announcement graphic/i })
		await user.click(next)
		expect(
			screen.getByRole("img", { name: /required documents for applying/i })
		).toBeInTheDocument()
		expect(
			screen.getByRole("img", { name: /five-step electronic notary public commissioning/i })
		).toBeInTheDocument()
		expect(
			screen.getByRole("img", { name: /august 10, 2026/i })
		).toBeInTheDocument()
	})
})
