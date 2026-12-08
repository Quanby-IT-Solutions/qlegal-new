import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ChannelSite } from "@/features/juannotaryo/components/channel-site"
import { JUANNOTARYO_BRAND } from "@/features/juannotaryo/lib/channel-brand"

import { PRC_BRAND } from "../lib/prc-brand"

describe("ChannelSite landing", () => {
	beforeEach(() => {
		// jsdom has no scrolling; the site scrolls to the top on every screen change.
		vi.spyOn(window, "scrollTo").mockImplementation(() => {})
	})

	it("renders the PRC Notaryo landing in its own scope, with the PRC partner", () => {
		const { container } = render(<ChannelSite brand={PRC_BRAND} />)
		expect(container.firstElementChild).toHaveClass("prc-site")
		expect(
			screen.getByRole("heading", { level: 1, name: "Kumusta! Welcome to PRC Notaryo." })
		).toBeInTheDocument()
		expect(
			screen.getAllByRole("button", { name: "Sign in or sign up to PRC Notaryo" }).length
		).toBeGreaterThan(0)
		expect(
			screen.getAllByAltText("Professional Regulation Commission, Republic of the Philippines")
				.length
		).toBeGreaterThan(0)
		expect(
			screen.getByText(/© PRC Notaryo · In partnership with PRC and NotarioPH/)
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
		expect(container.textContent).not.toMatch(/PRC/)
	})
})
