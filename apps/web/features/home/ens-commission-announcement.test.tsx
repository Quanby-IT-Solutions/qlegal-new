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

vi.mock("@/features/platform-modules/api/platform-modules.hooks", () => ({
	useCommissionApplicationsModuleEnabled: vi.fn(() => true),
}))

describe("EnsCommissionAnnouncement", () => {
	it("shows the commissioning details, images, and official resources", () => {
		render(<EnsCommissionAnnouncement isLoggedIn={false} />)

		expect(
			screen.getByRole("heading", {
				name: /electronic notarial commission applications open august 10, 2026/i,
			})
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
			"/register"
		)
	})

	it("changes images with controls and uses the application CTA for signed-in users", async () => {
		const user = userEvent.setup()
		render(<EnsCommissionAnnouncement isLoggedIn />)

		expect(screen.getByRole("link", { name: /apply through qlegal/i })).toHaveAttribute(
			"href",
			"/enp-commission-application"
		)
		await user.click(screen.getByRole("button", { name: /next announcement graphic/i }))
		expect(screen.getByRole("img", { name: /required documents/i })).toBeInTheDocument()
	})

	it("still shows the Supreme Court guide when the Commission Applications module is off", async () => {
		const { useCommissionApplicationsModuleEnabled } =
			await import("@/features/platform-modules/api/platform-modules.hooks")
		vi.mocked(useCommissionApplicationsModuleEnabled).mockReturnValueOnce(false)

		render(<EnsCommissionAnnouncement isLoggedIn />)

		expect(
			screen.getByRole("heading", {
				name: /electronic notarial commission applications open august 10, 2026/i,
			})
		).toBeInTheDocument()
		expect(screen.getByRole("img", { name: /supreme court explanation/i })).toBeInTheDocument()
		// In-app apply stays gated; fall back to register while the module is off.
		expect(screen.getByRole("link", { name: /apply as an enp/i })).toHaveAttribute(
			"href",
			"/register"
		)
	})
})
