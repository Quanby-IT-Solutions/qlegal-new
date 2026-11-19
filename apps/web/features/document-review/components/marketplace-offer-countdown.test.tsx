import { render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { MarketplaceOfferCountdown } from "./marketplace-offer-countdown"

describe("MarketplaceOfferCountdown", () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date("2026-01-15T12:00:00.000Z"))
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it("tells the client what to do if no send-quote arrives while the window is open", () => {
		render(
			<MarketplaceOfferCountdown
				offersOpenUntil="2026-01-15T12:20:00.000Z"
				mode="send-quote"
			/>
		)

		expect(screen.getByText("Waiting for quote")).toBeInTheDocument()
		expect(
			screen.getByText(
				/If none arrives, cancel and upload again, or book another notary/i
			)
		).toBeInTheDocument()
	})

	it("tells the client what to do if no competing offers arrive while the window is open", () => {
		render(
			<MarketplaceOfferCountdown
				offersOpenUntil="2026-01-15T12:20:00.000Z"
				mode="offer"
			/>
		)

		expect(screen.getByText("Notaries can quote for")).toBeInTheDocument()
		expect(
			screen.getByText(
				/If none arrive before the timer ends, cancel and upload again/i
			)
		).toBeInTheDocument()
	})

	it("covers both accept-if-offers and cancel-and-upload-again when the offer window has ended", () => {
		render(
			<MarketplaceOfferCountdown
				offersOpenUntil="2026-01-15T11:59:00.000Z"
				mode="offer"
			/>
		)

		expect(screen.getByText("Quote window ended")).toBeInTheDocument()
		expect(
			screen.getByText(
				/If any offers arrived, accept one below\. Otherwise cancel and upload again/i
			)
		).toBeInTheDocument()
	})

	it("keeps ENP open send-quote copy unchanged", () => {
		render(
			<MarketplaceOfferCountdown
				offersOpenUntil="2026-01-15T12:20:00.000Z"
				mode="send-quote"
				isEnp
			/>
		)

		expect(screen.getByText("Time left to send quote")).toBeInTheDocument()
		expect(
			screen.getByText(
				"You have 30 minutes from approval to send this quote. The client sees the same timer."
			)
		).toBeInTheDocument()
		expect(screen.queryByText(/cancel and upload again/i)).not.toBeInTheDocument()
	})

	it("formats multi-hour remaining time as hh:mm:ss, not total minutes", () => {
		render(
			<MarketplaceOfferCountdown
				offersOpenUntil="2026-01-16T10:00:00.000Z"
				variant="badge"
				isEnp
			/>
		)

		expect(screen.getByText("22:00:00")).toBeInTheDocument()
		expect(screen.queryByText(/^1320:/)).not.toBeInTheDocument()
	})

	it("formats a short quote window as hh:mm:ss", () => {
		render(
			<MarketplaceOfferCountdown
				offersOpenUntil="2026-01-15T12:20:00.000Z"
				variant="badge"
				isEnp
			/>
		)

		expect(screen.getByText("00:20:00")).toBeInTheDocument()
	})
})
