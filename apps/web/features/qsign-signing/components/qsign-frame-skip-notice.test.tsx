import { cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import type { FrameSkip } from "@repo/contracts"

import { QsignFrameSkipNotice } from "./qsign-frame-skip-notice"

const CARD: FrameSkip = {
	pageNumber: 5,
	part: "footer",
	code: "PAGE_TOO_SMALL",
	reason: "page cannot hold the notarial frame",
	message: "Page 5: The seal card was left off because the page is too small to hold it.",
}
const HEADER: FrameSkip = {
	pageNumber: 5,
	part: "header",
	code: "PAGE_TOO_SMALL",
	reason: "page cannot hold the notarial frame",
	message: "Page 5: The Notario.PH header was left off because the page is too small to hold it.",
}
const OTHER_PAGE: FrameSkip = {
	pageNumber: 7,
	part: "footer",
	code: "PAGE_TOO_SMALL",
	reason: "page cannot hold the notarial frame",
	message: "Page 7: The seal card was left off because the page is too small to hold it.",
}

describe("QsignFrameSkipNotice (QUA-630)", () => {
	afterEach(cleanup)

	it("shows nothing when every page got its frame", () => {
		const { container } = render(<QsignFrameSkipNotice skips={[]} />)
		expect(container).toBeEmptyDOMElement()
	})

	it("names each skipped page and why, in plain words", () => {
		render(<QsignFrameSkipNotice skips={[CARD, HEADER, OTHER_PAGE]} />)
		const notice = screen.getByRole("status")
		expect(
			within(notice).getByText("2 pages will not get their full notarial frame.")
		).toBeVisible()
		expect(within(notice).getByText(CARD.message)).toBeVisible()
		expect(within(notice).getByText(HEADER.message)).toBeVisible()
		expect(within(notice).getByText(OTHER_PAGE.message)).toBeVisible()
		expect(notice).toHaveTextContent("These pages are too small to hold it.")
	})

	it("says '1 page' for a single page, even when two parts were left off it", () => {
		render(<QsignFrameSkipNotice skips={[CARD, HEADER]} />)
		expect(screen.getByText("1 page will not get its full notarial frame.")).toBeVisible()
	})
})
