import { cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import type { FrameSkip } from "@repo/contracts"

import { QsignFrameSkipNotice } from "./qsign-frame-skip-notice"

const CARD: FrameSkip = {
	pageNumber: 3,
	part: "footer",
	code: "COVERS_CONTENT",
	reason: "footer seal card would cover document content",
	message:
		"Page 3: The seal card was left off because it would cover content in the bottom-right corner of the page.",
}
const HEADER: FrameSkip = {
	pageNumber: 3,
	part: "header",
	code: "COVERS_CONTENT",
	reason: "header would cover document content",
	message:
		"Page 3: The Notario.PH header was left off because it would cover content at the top of the page.",
}
const NARROW: FrameSkip = {
	pageNumber: 5,
	part: "footer",
	code: "PAGE_TOO_SMALL",
	reason: "page cannot hold the notarial frame",
	message: "Page 5: The seal card was left off because the page is too small to hold it.",
}

describe("QsignFrameSkipNotice (QUA-630)", () => {
	afterEach(cleanup)

	it("shows nothing when every page got its frame", () => {
		const { container } = render(<QsignFrameSkipNotice skips={[]} />)
		expect(container).toBeEmptyDOMElement()
	})

	it("names each skipped page and why, in plain words", () => {
		render(<QsignFrameSkipNotice skips={[CARD, HEADER, NARROW]} />)
		const notice = screen.getByRole("status")
		expect(
			within(notice).getByText("2 pages will not get their full notarial frame.")
		).toBeVisible()
		expect(within(notice).getByText(CARD.message)).toBeVisible()
		expect(within(notice).getByText(HEADER.message)).toBeVisible()
		expect(within(notice).getByText(NARROW.message)).toBeVisible()
		expect(notice).toHaveTextContent("The frame is not moved over your content")
	})

	it("says '1 page' for a single page, even when two parts were left off it", () => {
		render(<QsignFrameSkipNotice skips={[CARD, HEADER]} />)
		expect(screen.getByText("1 page will not get its full notarial frame.")).toBeVisible()
	})
})
