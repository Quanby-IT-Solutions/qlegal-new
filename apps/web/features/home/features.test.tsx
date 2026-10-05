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
	it("uses the updated blockchain security description", () => {
		render(<Features />)

		expect(
			screen.getByText(
				"Every notarized document is protected by a digital notarial seal and blockchain-secured in tamper-evident records ensuring authenticity, integrity, and a verifiable audit trail."
			)
		).toBeInTheDocument()
	})
})
