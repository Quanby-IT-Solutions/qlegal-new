import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { RevisedBadge } from "./revised-badge"

describe("RevisedBadge", () => {
	it("uses the secondary badge (not a primary wash) and links to the current code", () => {
		render(<RevisedBadge code="QS-CCCCC-CCCCC" />)
		const badge = screen.getByText("Revised")
		expect(badge.className).toContain("bg-secondary")
		expect(badge.className).not.toMatch(/bg-primary\/1\d/)
		expect(screen.getByRole("link", { name: /Revised/ })).toHaveAttribute(
			"href",
			"/verify/document/QS-CCCCC-CCCCC"
		)
	})
})
