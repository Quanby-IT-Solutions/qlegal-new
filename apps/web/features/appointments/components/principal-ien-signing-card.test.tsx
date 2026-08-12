import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { PendingPrincipalIenQuicksign } from "@repo/contracts"

import { PrincipalIenSigningCard } from "./principal-ien-signing-card"

function pendingIenQuicksign(
	overrides: Partial<PendingPrincipalIenQuicksign> = {}
): PendingPrincipalIenQuicksign {
	return {
		appointmentId: "apt_123",
		documentFileId: "file_123",
		documentTitle: "Special power of attorney",
		enpName: "Atty. Reyes",
		scheduledAt: "2026-08-11T10:00:00.000Z",
		signerRole: "principal",
		canSignNow: true,
		appointmentStatus: "in_session",
		...overrides,
	}
}

describe("PrincipalIenSigningCard", () => {
	it("opens the signing handoff in a new tab when it is the principal's turn", () => {
		render(<PrincipalIenSigningCard item={pendingIenQuicksign()} />)

		const link = screen.getByRole("link", { name: "Continue signing" })

		expect(link).toHaveAttribute(
			"href",
			"/appointments/apt_123/ien-sign?documentFileId=file_123&role=principal"
		)
		expect(link).toHaveAttribute("target", "_blank")
		expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"))
		expect(link).toHaveAttribute("rel", expect.stringContaining("noreferrer"))
	})
})
