import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { Features } from "./features"

vi.mock("@/features/home/components/how-it-works-lottie", () => ({
	HowItWorksLottie: () => <div />,
}))

vi.mock("@/features/home/ui/motion-effect", () => ({
	MotionEffect: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

describe("Features", () => {
	it("uses the updated digital seal description", () => {
		render(<Features />)

		expect(
			screen.getByText(
				"Each file carries an accredited notarial seal and a tamper-evident trail of the session."
			)
		).toBeInTheDocument()
	})
})
