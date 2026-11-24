import { act, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { NOTARIZED_HIGHLIGHT_MS } from "../lib/notarized-highlight"
import { NotarizedHighlight } from "./notarized-highlight"

function mockMotion(matches: boolean) {
	window.matchMedia = vi.fn().mockImplementation((query: string) => ({
		matches: matches && query.includes("prefers-reduced-motion"),
		media: query,
		onchange: null,
		addListener: vi.fn(),
		removeListener: vi.fn(),
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
		dispatchEvent: vi.fn(),
	}))
}

describe("NotarizedHighlight", () => {
	afterEach(() => {
		vi.useRealTimers()
		mockMotion(false)
	})

	it("scrolls the target into view, focuses it, and announces it", () => {
		const scrollIntoView = vi.fn()
		Element.prototype.scrollIntoView = scrollIntoView
		mockMotion(false)

		render(
			<NotarizedHighlight active announcement="Highlighted notarized documents for this booking.">
				<p>Affidavit of Loss</p>
			</NotarizedHighlight>
		)

		const frame = document.querySelector("[data-notarized-highlight='true']")
		expect(frame).not.toBeNull()
		expect(frame).toHaveAttribute("aria-current", "location")
		expect(frame).toHaveAttribute("tabindex", "-1")
		expect(frame).toHaveClass("ring-2", "bg-primary/10", "motion-reduce:transition-none")
		expect(frame).toHaveTextContent("Highlighted")
		expect(screen.getByRole("status")).toHaveTextContent(
			"Highlighted notarized documents for this booking."
		)
		expect(document.activeElement).toBe(frame)
		expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "center" })
	})

	it("fades the highlight after about 3 seconds", () => {
		vi.useFakeTimers()
		Element.prototype.scrollIntoView = vi.fn()

		render(
			<NotarizedHighlight active announcement="Highlighted notarized documents for this booking.">
				<p>Affidavit of Loss</p>
			</NotarizedHighlight>
		)

		expect(document.querySelector("[data-notarized-highlight='true']")).not.toBeNull()
		act(() => {
			vi.advanceTimersByTime(NOTARIZED_HIGHLIGHT_MS)
		})
		expect(document.querySelector("[data-notarized-highlight='true']")).toBeNull()
		expect(
			screen.queryByText("Highlighted", { selector: "[aria-hidden='true']" })
		).not.toBeInTheDocument()
		expect(screen.getByRole("status")).toHaveTextContent(
			"Highlighted notarized documents for this booking."
		)
	})

	it("scrolls instantly when the user prefers reduced motion", () => {
		const scrollIntoView = vi.fn()
		Element.prototype.scrollIntoView = scrollIntoView
		mockMotion(true)

		render(
			<NotarizedHighlight active announcement="Highlighted notarized document, Affidavit of Loss.">
				<p>Affidavit of Loss</p>
			</NotarizedHighlight>
		)

		expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "center" })
		expect(document.querySelector("[data-notarized-highlight='true']")).toHaveClass(
			"motion-reduce:transition-none"
		)
	})

	it("does nothing when it is not the deep-link target", () => {
		const scrollIntoView = vi.fn()
		Element.prototype.scrollIntoView = scrollIntoView

		render(
			<NotarizedHighlight
				active={false}
				announcement="Highlighted notarized documents for this booking."
			>
				<p>Affidavit of Loss</p>
			</NotarizedHighlight>
		)

		expect(scrollIntoView).not.toHaveBeenCalled()
		expect(document.querySelector("[data-notarized-highlight='true']")).toBeNull()
		expect(screen.queryByRole("status")).not.toBeInTheDocument()
		expect(screen.queryByText("Highlighted")).not.toBeInTheDocument()
		expect(document.activeElement).not.toHaveAttribute("data-notarized-highlight")
	})
})
