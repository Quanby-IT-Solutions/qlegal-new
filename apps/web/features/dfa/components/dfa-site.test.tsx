import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ChannelSite } from "@/features/juannotaryo/components/channel-site"
import { JUANNOTARYO_BRAND } from "@/features/juannotaryo/lib/channel-brand"

import { DFA_BRAND } from "../lib/dfa-brand"

describe("ChannelSite landing", () => {
	beforeEach(() => {
		// jsdom has no scrolling; the site scrolls to the top on every screen change.
		vi.spyOn(window, "scrollTo").mockImplementation(() => {})
	})

	it("renders the DFA Notaryo landing in its own scope, with the DFA partner", () => {
		const { container } = render(<ChannelSite brand={DFA_BRAND} />)
		expect(container.firstElementChild).toHaveClass("dfa-site")
		expect(
			screen.getByRole("heading", { level: 1, name: "Kumusta! Welcome to DFA Notaryo." })
		).toBeInTheDocument()
		expect(
			screen.getAllByRole("button", { name: "Sign in or sign up to DFA Notaryo" }).length
		).toBeGreaterThan(0)
		expect(
			screen.getAllByAltText("Department of Foreign Affairs, Philippines").length
		).toBeGreaterThan(0)
		expect(
			screen.getByText(/© DFA Notaryo · In partnership with DFA and NotarioPH/)
		).toBeInTheDocument()
		expect(container.textContent).not.toMatch(/JuanPay|JuanNotaryo/)
	})

	it("still renders the JuanNotaryo landing exactly as branded before", () => {
		const { container } = render(<ChannelSite brand={JUANNOTARYO_BRAND} />)
		expect(container.firstElementChild).toHaveClass("jn-site")
		expect(
			screen.getByRole("heading", { level: 1, name: "Kumusta! Welcome to JuanNotaryo." })
		).toBeInTheDocument()
		expect(screen.getByText(/© JuanNotaryo · Powered by JuanPay and NotarioPH/)).toBeInTheDocument()
		expect(container.textContent).not.toMatch(/DFA/)
	})
})
