import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { EnpProfileHero } from "./enp-profile-hero"

const tokensContentMock = vi.fn(({ variant }: { variant?: string }) => (
	<div data-testid="tokens-summary">Tokens variant: {variant}</div>
))

vi.mock("@/features/tokens/components/tokens-content", () => ({
	TokensContent: (props: { role: "enp"; variant?: string }) => tokensContentMock(props),
}))

vi.mock("./profile-avatar-uploader", () => ({
	ProfileAvatarUploader: () => <div data-testid="avatar-uploader" />,
}))

vi.mock("./enp-notarial-seal-card", () => ({
	EnpNotarialSealBesideName: () => <div data-testid="notarial-seal" />,
}))

describe("EnpProfileHero", () => {
	it("shows the ENP account badge and compact token summary", () => {
		const profile = {
			name: "Karina Dotsok",
			email: "karina.dotsok@eleken.co",
			role: "enp",
			hasEnpProfile: true,
			accountRoleBadge: "enp",
			rollNumber: "12345",
			commissionNumber: "NPN-001",
		} as UserProfile

		render(<EnpProfileHero profile={profile} />)

		expect(screen.getByText("Karina Dotsok")).toBeInTheDocument()
		expect(screen.getByText("ENP")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "ENP account type details" })).toHaveTextContent(
			"ENP"
		)
		expect(screen.getByTestId("tokens-summary")).toHaveTextContent("Tokens variant: summary")
		expect(screen.getByTestId("notarial-seal")).toBeInTheDocument()
	})
})
