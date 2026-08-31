import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { HeroVisualStage } from "./hero-visual-stage"

vi.mock("@/features/home/components/home-demo-mux-player", () => ({
	HomeDemoMuxPlayer: ({ onEnded }: { onEnded?: () => void }) => (
		<div data-testid="home-demo-mux-player">
			<button type="button" onClick={() => onEnded?.()}>
				Finish demo
			</button>
		</div>
	),
}))

vi.mock("@/features/home/components/hero-card-stack", () => ({
	HeroCardStack: () => <div data-testid="hero-card-stack">Card stack</div>,
}))

describe("HeroVisualStage", () => {
	it("shows the demo video first and switches to onboarding after playback ends", async () => {
		const user = userEvent.setup()
		render(<HeroVisualStage variant="mobile" />)

		expect(screen.getByTestId("home-demo-mux-player")).toBeInTheDocument()
		expect(screen.queryByRole("region", { name: /how onboarding works/i })).not.toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: /finish demo/i }))

		await waitFor(() => {
			expect(screen.queryByTestId("home-demo-mux-player")).not.toBeInTheDocument()
		})
		expect(screen.getByRole("region", { name: /how onboarding works/i })).toBeInTheDocument()
	})

	it("switches desktop onboarding to the card stack after the demo ends", async () => {
		const user = userEvent.setup()
		render(<HeroVisualStage variant="desktop" />)

		expect(screen.getByTestId("home-demo-mux-player")).toBeInTheDocument()
		await user.click(screen.getByText("Finish demo"))

		await waitFor(() => {
			expect(screen.getByTestId("hero-card-stack")).toBeInTheDocument()
		})
	})
})
