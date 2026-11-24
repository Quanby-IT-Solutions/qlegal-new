import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import {
	countReviewFilePreSigned,
	reviewFileSignerInitials,
	reviewFileSignerSecondaryLine,
} from "../lib/review-file-signer-summary"
import { formatSigningPartyDate } from "../lib/signing-party-status"

import { ReviewFileSignerSummary } from "./review-file-signer-summary"

describe("reviewFileSignerInitials", () => {
	it("uses the first and last name and skips a Roman suffix", () => {
		expect(reviewFileSignerInitials("Jose Rizal Cruz III")).toBe("JC")
		expect(reviewFileSignerInitials("Luke Client")).toBe("LC")
		expect(reviewFileSignerInitials("Ana")).toBe("AN")
	})
})

describe("countReviewFilePreSigned", () => {
	it("counts only pre_signed parties as pre-signed", () => {
		expect(
			countReviewFilePreSigned([
				{ name: "Luke Client", signingStatus: "to_sign" },
				{ name: "asdzxcz zxcasdaqwdas", signingStatus: "pre_signed" },
				{ name: "asdasd asdasd", signingStatus: "pre_signed" },
			])
		).toEqual({ preSigned: 2, total: 3 })
	})
})

describe("reviewFileSignerSecondaryLine", () => {
	it("includes the place and the date only when the party is pre-signed", () => {
		expect(
			reviewFileSignerSecondaryLine(
				{
					name: "Ana Cruz",
					role: "client",
					signingStatus: "pre_signed",
					signedAt: "2026-11-05",
					signedLocation: "Makati",
				},
				1,
				"live"
			)
		).toBe(`Client · Makati · ${formatSigningPartyDate("2026-11-05")}`)
		expect(
			reviewFileSignerSecondaryLine(
				{
					name: "Luke Client",
					role: "principal",
					signingStatus: "to_sign",
					signedAt: "2026-11-05",
					signedLocation: "Manila",
				},
				0,
				"live"
			)
		).toBe("Principal · Manila")
	})
})

const mixedParties = [
	{ name: "Luke Client", role: "principal", signingStatus: "to_sign" as const },
	{
		name: "asdzxcz zxcasdaqwdas",
		role: "client" as const,
		signingStatus: "pre_signed" as const,
		signedAt: "2026-11-05",
	},
	{
		name: "asdasd asdasd",
		role: "client" as const,
		signingStatus: "pre_signed" as const,
		signedAt: "2026-11-06",
	},
]

describe("ReviewFileSignerSummary", () => {
	it("shows the already-signed count and hides signer rows until expanded", () => {
		render(<ReviewFileSignerSummary parties={mixedParties} signingMode="live" />)

		expect(screen.getByText("2 of 3 already signed")).toBeVisible()
		expect(screen.getByRole("button", { name: /View signers/i })).toHaveAttribute(
			"aria-expanded",
			"false"
		)
		expect(screen.queryByText("Luke Client")).not.toBeInTheDocument()
		expect(screen.queryByText("Unsigned")).not.toBeInTheDocument()
	})

	it("expands rows with name, role, date, and status pills, then collapses again", async () => {
		const user = userEvent.setup()
		render(<ReviewFileSignerSummary parties={mixedParties} signingMode="live" />)

		const toggle = screen.getByRole("button", { name: /View signers/i })
		const listId = toggle.getAttribute("aria-controls")
		expect(listId).toBeTruthy()

		await user.click(toggle)
		expect(toggle).toHaveAttribute("aria-expanded", "true")
		expect(toggle).toHaveAccessibleName(/Hide signers/i)
		const list = document.getElementById(listId!)
		expect(list).not.toBeNull()

		expect(within(list!).getByText("Luke Client")).toBeVisible()
		expect(within(list!).getByText("Principal")).toBeVisible()
		expect(within(list!).getByText("Unsigned")).toBeVisible()
		expect(
			within(list!).getByText(`Client · ${formatSigningPartyDate("2026-11-05")}`)
		).toBeVisible()
		expect(
			within(list!).getByText(`Client · ${formatSigningPartyDate("2026-11-06")}`)
		).toBeVisible()
		expect(within(list!).getAllByText("Pre-signed")).toHaveLength(2)
		expect(within(list!).getByText("Luke Client").closest("p")).toHaveClass("truncate")

		await user.click(toggle)
		expect(toggle).toHaveAttribute("aria-expanded", "false")
		expect(screen.queryByText("Luke Client")).not.toBeInTheDocument()
	})

	it("toggles from the keyboard and keeps focus on the button", async () => {
		const user = userEvent.setup()
		render(<ReviewFileSignerSummary parties={mixedParties} signingMode="live" />)

		const toggle = screen.getByRole("button", { name: /View signers/i })
		toggle.focus()
		await user.keyboard("{Enter}")
		expect(toggle).toHaveAttribute("aria-expanded", "true")
		expect(toggle).toHaveFocus()
		await user.keyboard(" ")
		expect(toggle).toHaveAttribute("aria-expanded", "false")
	})

	it("caps stacked avatars at six and shows a leftover count", () => {
		const parties = Array.from({ length: 8 }, (_, index) => ({
			name: `Signer ${index + 1} Surname`,
			role: index === 0 ? "principal" : "client",
			signingStatus: "to_sign" as const,
		}))
		render(<ReviewFileSignerSummary parties={parties} signingMode="live" />)

		expect(screen.getByText("0 of 8 already signed")).toBeVisible()
		expect(screen.getByText("+2")).toBeVisible()
		expect(screen.getByTitle("2 more signers")).toBeInTheDocument()
	})
})