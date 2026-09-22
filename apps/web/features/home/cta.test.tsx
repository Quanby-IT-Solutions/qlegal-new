import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { CTA } from "./cta"

vi.mock("@hugeicons/react", () => ({
	HugeiconsIcon: () => <span aria-hidden="true" />,
}))

vi.mock("@/features/home/ui/motion-effect", () => ({
	MotionEffect: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

describe("CTA", () => {
	it("emphasizes QLegal and FREE in the pricing description", () => {
		render(<CTA />)

		for (const text of ["QLegal", "FREE"]) {
			const emphasizedText = screen.getByText(text)
			expect(emphasizedText.tagName).toBe("STRONG")
			expect(emphasizedText).toHaveClass("text-primary", "font-bold")
		}
	})

	it("routes business calls to action to the sales-led inquiry flow", () => {
		render(<CTA />)

		expect(screen.getByRole("link", { name: "Join QLegal for Business" })).toHaveAttribute(
			"href",
			"/talk-to-sales"
		)
		expect(screen.queryAllByRole("link").map(link => link.getAttribute("href"))).not.toContain(
			"/register?type=enterprise"
		)
	})
})
