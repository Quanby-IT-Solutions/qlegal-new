import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { PublicProfile } from "@repo/contracts"

import { PublicProfileHeader } from "./public-profile-header"

vi.mock("./public-profile-actions", () => ({
	PublicProfileActions: ({ isOwner }: { isOwner: boolean }) => (
		<div data-testid="actions">{isOwner ? "owner" : "visitor"}</div>
	),
}))

vi.mock("./public-profile-online-badge", () => ({
	PublicProfileOnlineBadge: ({ id }: { id: string }) => (
		<span data-testid="online-badge">{id}</span>
	),
}))

const enp: PublicProfile = {
	id: "enp_1",
	displayName: "Atty. Ana Cruz",
	kind: "enp",
	photoUrl: null,
	city: "Makati, Metro Manila",
	bionote: "Hello",
	offers: { notarization: true, consultation: true },
	commission: { validUntil: "2027-03-31T00:00:00.000Z" },
	isOnline: true,
}

describe("PublicProfileHeader", () => {
	it("shows name, role, commission validity and status, city and presence", () => {
		render(<PublicProfileHeader profile={enp} isLoggedIn isOwner={false} />)
		expect(screen.getByRole("heading", { level: 1, name: "Atty. Ana Cruz" })).toBeInTheDocument()
		expect(screen.getByText("ENP")).toBeInTheDocument()
		expect(screen.getByText("Commission active")).toBeInTheDocument()
		expect(screen.getByText("Valid until March 31, 2027")).toBeInTheDocument()
		expect(screen.getByText("Makati, Metro Manila")).toBeInTheDocument()
		// Presence is the live badge's job; the cached profile never carries it.
		expect(screen.getByTestId("online-badge")).toHaveTextContent("enp_1")
		expect(screen.getByRole("img", { name: "Atty. Ana Cruz" })).toBeInTheDocument()
		expect(screen.getByText("AC")).toBeInTheDocument()
	})

	it("shows a lawyer without a commission strip", () => {
		render(
			<PublicProfileHeader
				profile={{
					...enp,
					kind: "lawyer",
					commission: null,
					offers: { notarization: false, consultation: true },
					isOnline: false,
				}}
				isLoggedIn={false}
				isOwner={false}
			/>
		)
		expect(screen.getByText("Lawyer")).toBeInTheDocument()
		expect(screen.queryByText("Commission active")).not.toBeInTheDocument()
		expect(screen.queryByText(/Valid until/)).not.toBeInTheDocument()
	})

	it("never renders a fee, a commission number, an email or a phone", () => {
		const { container } = render(<PublicProfileHeader profile={enp} isLoggedIn isOwner={false} />)
		const text = container.textContent ?? ""
		expect(text).not.toMatch(/@/)
		expect(text).not.toMatch(/₱|PHP|fee|rating|review/i)
		expect(text).not.toMatch(/commission (no|number)|NPN|roll/i)
		expect(text).not.toMatch(/\+?63\d{9,}|09\d{9}/)
	})

	it("tells the actions whether the viewer owns the page", () => {
		render(<PublicProfileHeader profile={enp} isLoggedIn isOwner />)
		expect(screen.getByTestId("actions")).toHaveTextContent("owner")
	})
})
