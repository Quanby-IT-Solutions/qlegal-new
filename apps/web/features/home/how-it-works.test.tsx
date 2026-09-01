import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { HowItWorks } from "./how-it-works"

vi.mock("@/features/home/components/how-it-works-lottie", () => ({
	HowItWorksLottie: ({ src, playing }: { src: string; playing: boolean }) => (
		<div data-testid={`lottie-${src}`} data-playing={String(playing)} />
	),
}))

describe("HowItWorks", () => {
	it("plays the assigned Lottie when a step card is toggled", () => {
		render(<HowItWorks />)

		expect(screen.getByTestId("lottie-/home/lottie/upload_a_document_2.json")).toHaveAttribute(
			"data-playing",
			"false"
		)
		expect(screen.getByTestId("lottie-/home/lottie/review_and_pay.json")).toBeInTheDocument()
		expect(screen.getByTestId("lottie-/home/lottie/review_and_sign.json")).toBeInTheDocument()

		fireEvent.click(screen.getByRole("button", { name: /upload document/i }))

		expect(screen.getByTestId("lottie-/home/lottie/upload_a_document_2.json")).toHaveAttribute(
			"data-playing",
			"true"
		)
		expect(screen.getByTestId("lottie-/home/lottie/review_and_pay.json")).toHaveAttribute(
			"data-playing",
			"false"
		)
	})

	it("shows the gold seal on the Notarize Complete step", () => {
		render(<HowItWorks />)

		expect(screen.getByRole("img", { name: /qlegal gold seal/i })).toHaveAttribute(
			"src",
			expect.stringContaining("qlegal_gold_seal.png")
		)
	})
})
