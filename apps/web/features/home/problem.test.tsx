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
	it("shows the verified-identity pillars and CTAs", () => {
		render(<Problem />)

		expect(
			screen.getByRole("heading", {
				name: /every notarization is securely linked to a verified identity/i,
			})
		).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /let's get started/i })).toHaveAttribute(
			"href",
			"/register"
		)
		expect(screen.getByRole("link", { name: /request an enterprise demo/i })).toHaveAttribute(
			"href",
			"/talk-to-sales"
		)
		expect(
			screen.getByRole("link", { name: /explore notarioph by qlegal for enterprise/i })
		).toHaveAttribute("href", "/register/business")
		expect(screen.getByRole("link", { name: /talk to our api team/i })).toHaveAttribute(
			"href",
			"/talk-to-sales"
		)
	})

	it("uses NotarioPH by QLegal branding for the enterprise pillars", () => {
		render(<Problem />)

		expect(
			screen.getByRole("heading", { name: "Built for High-Volume Notarization" })
		).toBeInTheDocument()
		expect(
			screen.getByRole("heading", { name: "Enterprise-Ready Integration" })
		).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Notarize in Minutes" })).toBeInTheDocument()
		expect(screen.queryByText("Explore QLegal for Business")).not.toBeInTheDocument()
		expect(screen.queryByText("Explore Quanby Legal for Business")).not.toBeInTheDocument()
	})
})
