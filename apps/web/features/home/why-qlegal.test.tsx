import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { WhyQLegal } from "./why-qlegal"

vi.mock("@/features/home/components/landing-notarize-button", () => ({
	LandingNotarizeButton: ({
		className,
		children,
	}: {
		className?: string
		children?: React.ReactNode
	}) => (
		<button type="button" className={className}>
			{children}
		</button>
	),
}))

vi.mock("@/features/home/ui/motion-effect", () => ({
	MotionEffect: ({
		children,
		inView: _inView,
		fade: _fade,
		slide: _slide,
		delay: _delay,
		transition: _transition,
		...props
	}: {
		children: React.ReactNode
		inView?: boolean
		fade?: boolean
		slide?: unknown
		delay?: number
		transition?: unknown
		[key: string]: unknown
	}) => (
		<div data-slot="motion-effect" {...props}>
			{children}
		</div>
	),
}))

describe("WhyQLegal", () => {
	it("presents each supplied Why QLegal story in its own animated row", () => {
		render(<WhyQLegal />)

		const section = screen.getByRole("region", { name: "Why QLegal?" })

		expect(
			within(section).getByRole("heading", {
				name: "Every Signature. Verified. Every Document. Trusted.",
			})
		).toBeVisible()
		expect(
			within(section).getByRole("heading", {
				name: "Electronic Notarization Is Just the Beginning",
			})
		).toBeVisible()
		expect(
			within(section).getByText("Secure the Transaction. Verify the Identity. Preserve the Trust.")
		).toBeVisible()

		const expectedStories = [
			["Every Signature. Verified. Every Document. Trusted.", "/about/qlegal1.jpg"],
			["Secure Your Business. Build Trust with QLegal.", "/about/qlegal2.jpg"],
			["Pioneering the Future of Digital Trust", "/about/qlegal3.jpg"],
			["Technology Verifies. Humans Build Trust.", "/about/qlegal4.jpg"],
			["Human Trust, Powered by Technology", "/about/qlegal7.jpg"],
			["Defining What Matters: Trust in Every Digital Transaction", "/about/qlegal5.jpg"],
			["Compliance at the Core", "/about/qlegal6.jpg"],
			["Built to Protect What Matters", "/about/qlegal8.jpg"],
			["Electronic Notarization Is Just the Beginning", "/about/qlegal9.jpg"],
		] as const

		const rows = within(section).getAllByTestId("why-qlegal-row")
		expect(rows).toHaveLength(9)
		expect(within(section).getAllByRole("img")).toHaveLength(9)

		for (const [index, [title, imagePath]] of expectedStories.entries()) {
			const row = rows[index]
			const heading = within(row).getByRole("heading", { name: title })
			expect(heading).toBeVisible()
			expect(heading).toHaveClass("text-primary")
			expect(decodeURIComponent(within(row).getByRole("img").getAttribute("src") ?? "")).toContain(
				imagePath
			)
			expect(row).toHaveAttribute("data-slot", "motion-effect")
		}
	})

	it("starts with the Why QLegal heading without an About QLegal label", () => {
		render(<WhyQLegal />)

		const section = screen.getByRole("region", { name: "Why QLegal?" })
		expect(within(section).queryByText("About QLegal")).not.toBeInTheDocument()
		const headings = within(section).getAllByRole("heading", { name: "Why QLegal?" })
		expect(headings[0]).toHaveClass("bg-linear-to-r", "bg-clip-text", "text-transparent")
		expect(headings[1]).not.toHaveClass("text-transparent")
	})

	it("uses stacked mobile rows that become two columns on larger screens", () => {
		render(<WhyQLegal />)

		const rows = screen.getAllByTestId("why-qlegal-row")
		expect(rows).toHaveLength(9)
		for (const row of rows) {
			expect(row).toHaveClass("grid")
			expect(row).toHaveClass("lg:grid-cols-2")

			const heading = within(row).getByRole("heading", { level: 3 })
			expect(heading).toHaveClass("text-3xl", "sm:text-3xl")

			for (const description of row.querySelectorAll("p")) {
				expect(description).toHaveClass("text-sm", "sm:text-lg")
			}
		}
	})

	it("emphasizes the Quanby Legal or QLegal name in purple", () => {
		render(<WhyQLegal />)

		const name = screen.getByText("Quanby Legal or QLegal")
		expect(name.tagName).toBe("STRONG")
		expect(name).toHaveClass("font-bold", "text-primary")
	})

	it("ends with a responsive gradient call to action", () => {
		render(<WhyQLegal />)

		const section = screen.getByRole("region", { name: "Why QLegal?" })
		expect(section).toHaveClass("pb-0", "lg:pt-28")

		const heading = screen.getByRole("heading", {
			name: "Secure the Transaction. Verify the Identity. Preserve the Trust.",
		})
		expect(heading).toHaveClass(
			"block",
			"mx-auto",
			"max-w-6xl",
			"text-center",
			"bg-linear-to-r",
			"from-[rgb(91,26,128)]",
			"to-[rgb(233,30,140)]",
			"bg-clip-text",
			"text-transparent",
			"lg:text-5xl"
		)
		expect(heading).not.toHaveClass("sm:whitespace-nowrap")
		expect(heading.parentElement).toHaveClass("lg:mt-20")

		const notarizeButton = screen.getByRole("button", { name: "Notarize Now" })
		const applyLink = screen.getByRole("link", { name: "Apply as an ENP" })
		expect(applyLink).toHaveAttribute("href", "/enp-commission-application")
		expect(notarizeButton).toHaveClass("w-full", "sm:w-auto")
		expect(applyLink).toHaveClass("w-full", "sm:w-auto")
		expect(notarizeButton.parentElement).toHaveClass("mt-6", "flex-col", "sm:flex-row")
	})
})
