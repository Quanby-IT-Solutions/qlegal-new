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
		signingLinksSent: true,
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

	it("disables continue signing until the ENO sends the signing links", () => {
		render(
			<PrincipalIenSigningCard
				item={pendingIenQuicksign({ canSignNow: true, signingLinksSent: false })}
			/>
		)

		expect(screen.queryByRole("link", { name: "Continue signing" })).toBeNull()
		expect(screen.getByRole("button", { name: "Continue signing" })).toBeDisabled()
		expect(screen.getByText(/waiting for eno/i)).toBeInTheDocument()
		expect(screen.getByText(/the notary has not sent the signing link yet/i)).toBeInTheDocument()
	})

	it("disables continue signing before the signer schedule window", () => {
		render(
			<PrincipalIenSigningCard
				item={pendingIenQuicksign({
					canSignNow: false,
					signingLinksSent: true,
					availableAt: "2026-09-12T08:00:00.000Z",
				})}
			/>
		)

		expect(screen.queryByRole("link", { name: "Continue signing" })).toBeNull()
		expect(screen.getByRole("button", { name: "Continue signing" })).toBeDisabled()
		expect(screen.getByText(/scheduled/i)).toBeInTheDocument()
		expect(screen.getByText(/available at/i)).toBeInTheDocument()
	})
})
