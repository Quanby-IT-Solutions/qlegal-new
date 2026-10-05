import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { HowItWorks } from "./how-it-works"

vi.mock("@/features/home/components/how-it-works-lottie", () => ({
	HowItWorksLottie: ({ src, playing }: { src: string; playing: boolean }) => (
		<div data-testid={`lottie-${src}`} data-playing={String(playing)} />
	),
}))

describe("HowItWorks", () => {
	it("uses the updated heading and centers its description", () => {
		render(<HowItWorks />)

		const heading = screen.getByRole("heading", {
			name: "Securely notarize your document in minutes.",
		})
		const description = screen.getByText(
			"No office visits No printing. No couriers. Complete the entire notarization process in your browser, anytime 24/7."
		)

		expect(heading).toHaveClass("font-bold")
		expect(description).toHaveClass("text-center")
		expect(description).not.toHaveClass("text-justify")
	})

	it("plays the assigned Lottie when a step card is toggled", () => {
		render(<HowItWorks />)

		expect(screen.getByTestId("lottie-/home/lottie/review_and_pay.json")).toBeInTheDocument()
		expect(screen.getByTestId("lottie-/home/lottie/review_and_sign.json")).toBeInTheDocument()

		fireEvent.click(screen.getByRole("button", { name: /review & pay/i }))

		expect(screen.getByTestId("lottie-/home/lottie/review_and_pay.json")).toHaveAttribute(
			"data-playing",
			"true"
		)
		expect(screen.getByTestId("lottie-/home/lottie/review_and_sign.json")).toHaveAttribute(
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

	it("shows the updated verification and completion steps", () => {
		render(<HowItWorks />)

		for (const item of [
			"Liveness & KYC Check",
			"Location Verification",
			"Document Acknowledgment",
			"Secure Signing",
			"Notarization Completed",
			"View, Download & Save Document",
		]) {
			expect(screen.getByText(item)).toBeInTheDocument()
		}
		expect(screen.getByRole("heading", { name: "Notarization Complete" })).toBeInTheDocument()
	})

	it("shows all four steps without the notarial document type selection", () => {
		render(<HowItWorks />)

		expect(screen.getByRole("heading", { name: "Upload Document" })).toBeInTheDocument()
		expect(screen.queryByText("Select Type of Notarial Document")).not.toBeInTheDocument()
		for (const number of ["1", "2", "3", "4"]) {
			expect(screen.getByText(number)).toBeInTheDocument()
		}
		expect(document.querySelector("#how-it-works ol")).toHaveClass("lg:grid-cols-4")
	})
})
