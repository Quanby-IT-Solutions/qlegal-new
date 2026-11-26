import { render, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EnterpriseLinkJoinContent, linkReasonSentence } from "./enterprise-link-join-content"

const state = vi.hoisted(() => ({
	invite: null as null | Record<string, unknown>,
	user: { name: "Dina Decline", email: "decline.t014.qa@qa.invalid" } as null | {
		name: string
		email: string
	},
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/core/components/logo", () => ({ Logo: () => null }))
vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: {
		useSession: () => ({ isPending: false, data: state.user ? { user: state.user } : null }),
		signOut: vi.fn(),
	},
}))
vi.mock("@/features/enterprises/api/enterprises.hooks", () => ({
	useEnterpriseLinkInviteResolveQuery: () => ({
		isPending: false,
		isError: false,
		data: state.invite,
	}),
	useAcceptEnterpriseLinkInviteMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
	useDeclineEnterpriseLinkInviteMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
}))

function ready(childName: string, parentName = "Acme Company") {
	return {
		parentName,
		status: "pending",
		expiresAt: "2026-12-02T00:00:00.000Z",
		childId: "child-1",
		childName,
		canAccept: true,
		reason: null,
	}
}

describe("EnterpriseLinkJoinContent (§6.2)", () => {
	beforeEach(() => {
		state.user = { name: "Dina Decline", email: "decline.t014.qa@qa.invalid" }
	})

	it("renders the exact ready copy, even when the department is named like a button", () => {
		state.invite = ready("Decline Department")
		render(<EnterpriseLinkJoinContent token="tok" />)

		expect(
			screen.getByRole("heading", { name: "Link Decline Department under Acme Company?" })
		).toBeInTheDocument()
		const body = screen.getByTestId("link-invite-body")
		expect(body.textContent).toBe(
			"Acme Company's clients will be able to book your notaries. Acme Company's admin will be able to manage Decline Department."
		)
		// The names are emphasised text inside the sentence, not controls.
		expect(within(body).queryByRole("button")).not.toBeInTheDocument()
		expect(within(body).getAllByText("Acme Company")).toHaveLength(2)

		const session = screen.getByTestId("link-invite-session")
		expect(session.textContent).toBe(
			"Signed in as Dina Declinedecline.t014.qa@qa.invalid · owner of Decline Department"
		)

		const actions = screen.getByRole("group", { name: "Respond to this invite" })
		expect(
			within(actions)
				.getAllByRole("button")
				.map(button => button.textContent)
		).toEqual(["Decline", "Accept invite"])
		expect(body.contains(actions)).toBe(false)
	})

	it("shows the can't-be-completed reason as one sentence", () => {
		state.invite = { ...ready("Cruz & Associates"), canAccept: false, reason: "Too deep" }
		render(<EnterpriseLinkJoinContent token="tok" />)
		expect(
			screen.getByRole("heading", { name: "This link can't be completed." })
		).toBeInTheDocument()
		expect(screen.getByRole("alert").textContent).toBe("Too deep.")
	})

	it("ends a reason with exactly one full stop", () => {
		expect(linkReasonSentence("Already in your tree.")).toBe("Already in your tree.")
		expect(linkReasonSentence("Deeper than 3 levels")).toBe("Deeper than 3 levels.")
	})
})
