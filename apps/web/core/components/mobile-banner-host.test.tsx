import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { dismissMobileBanner, showMobileBanner } from "@/core/lib/mobile-banner"

import { MobileBannerHost } from "./mobile-banner-host"

afterEach(() => {
	dismissMobileBanner("a")
	window.innerWidth = 1024
})

describe("MobileBannerHost", () => {
	it("shows a banner on a phone and dismisses it", () => {
		window.innerWidth = 500
		render(<MobileBannerHost />)

		act(() => showMobileBanner({ id: "a", title: "Failed", description: "Try again." }))

		expect(screen.getByText("Failed")).toBeInTheDocument()
		expect(screen.getByText("Try again.")).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Dismiss" }))
		expect(screen.queryByText("Failed")).not.toBeInTheDocument()
	})

	it("closes the banner after its action works, and keeps it when the action fails", () => {
		window.innerWidth = 500
		const onClick = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(undefined)
		render(<MobileBannerHost />)
		act(() =>
			showMobileBanner({ id: "a", title: "Pop-up blocked", action: { label: "Open", onClick } })
		)

		fireEvent.click(screen.getByRole("button", { name: "Open" }))
		expect(screen.getByText("Pop-up blocked")).toBeInTheDocument()

		fireEvent.click(screen.getByRole("button", { name: "Open" }))
		expect(screen.queryByText("Pop-up blocked")).not.toBeInTheDocument()
		expect(onClick).toHaveBeenCalledTimes(2)
	})

	it("renders nothing on desktop", () => {
		const { container } = render(<MobileBannerHost />)

		act(() => showMobileBanner({ id: "a", title: "Failed" }))

		expect(container).toBeEmptyDOMElement()
	})
})
