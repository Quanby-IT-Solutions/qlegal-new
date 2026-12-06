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

	it("renders the PRC landing in its own scope, crediting only NotarioPH", () => {
		const { container } = render(<ChannelSite brand={PRC_BRAND} />)
		expect(container.firstElementChild).toHaveClass("prc-site")
		expect(
			screen.getByRole("heading", { level: 1, name: "Kumusta! Welcome to PRC." })
		).toBeInTheDocument()
		expect(
			screen.getAllByRole("button", { name: "Sign in or sign up to PRC" }).length
		).toBeGreaterThan(0)
		expect(screen.getAllByAltText("NotarioPH — Operated by Quanby Legal").length).toBeGreaterThan(0)
		expect(
			screen.getByText(/© PRC · Powered by NotarioPH, operated by Quanby Legal/)
		).toBeInTheDocument()
		expect(container.textContent).not.toMatch(/JuanPay|JuanNotaryo|Notaryo|In partnership/)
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
