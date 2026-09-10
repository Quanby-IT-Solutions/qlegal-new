import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { Problem } from "./problem"

vi.mock("@/features/home/ui/motion-effect", () => ({
	MotionEffect: ({ children, ...props }: { children: React.ReactNode; [key: string]: unknown }) => {
		const {
			inView: _inView,
			fade: _fade,
			slide: _slide,
			delay: _delay,
			transition: _transition,
			...htmlProps
		} = props
		return <div {...htmlProps}>{children}</div>
	},
}))

describe("Problem", () => {
	it("renders NotarioPH certainty pillars with enterprise CTAs", () => {
		render(<Problem />)

		expect(screen.getByText("NotarioPH certainty")).toBeInTheDocument()
		expect(
			screen.getByRole("heading", {
				name: "Every notarization is securely linked to a verified identity",
			})
		).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Notarize in Minutes" })).toBeInTheDocument()
		expect(
			screen.getByRole("heading", { name: "Built for High-Volume Notarization" })
		).toBeInTheDocument()
		expect(
			screen.getByRole("heading", { name: "Enterprise-Ready Integration" })
		).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /Explore NotarioPH for Enterprise/i })).toHaveAttribute(
			"href",
			"/register/business"
		)
		expect(screen.getByRole("link", { name: /Let's Get Started/i })).toHaveAttribute(
			"href",
			"/register"
		)
	})
})
