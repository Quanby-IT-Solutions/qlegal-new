import { render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PublicProfileActions } from "./public-profile-actions"
import { PublicProfileIntentProvider } from "./public-profile-intent-provider"

/**
 * The real provider and the real actions together (only the router and the chat sheet are faked):
 * a guest who signed in for Message lands on `/u/{id}?action=message` and the chat opens.
 */

const nav = vi.hoisted(() => ({ search: "", replaced: [] as string[] }))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
	usePathname: () => "/u/enp_1",
	useSearchParams: () => new URLSearchParams(nav.search),
}))
vi.mock("@/features/auth/lib/post-login-redirect", () => ({
	consumePostLoginRedirect: vi.fn(),
	savePostLoginRedirect: vi.fn(),
}))
vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: {
			role: "client",
			termsAcceptedAt: "2026-01-01T00:00:00.000Z",
			identityStatus: "verified",
		},
		isLoading: false,
		isPending: false,
	}),
}))
vi.mock("@/features/consultation/components/consultation-chat-dialog", () => ({
	ConsultationChatDialog: ({
		peer,
	}: {
		peer: { id: string; name: string; kind: string } | null
	}) =>
		peer ? (
			<div role="dialog" aria-label="chat">{`${peer.id}|${peer.name}|${peer.kind}`}</div>
		) : null,
}))

const offers = { notarization: true, consultation: true }
const profile = { id: "enp_1", displayName: "Atty. Ana Cruz", kind: "enp" as const }

function page(props: { isLoggedIn: boolean; isOwner?: boolean }) {
	return (
		<PublicProfileIntentProvider
			offers={offers}
			isLoggedIn={props.isLoggedIn}
			isOwner={props.isOwner ?? false}
		>
			<PublicProfileActions
				profile={profile}
				isLoggedIn={props.isLoggedIn}
				isOwner={props.isOwner ?? false}
			/>
		</PublicProfileIntentProvider>
	)
}

describe("returning from sign-in with ?action=message", () => {
	beforeEach(() => {
		nav.search = ""
		nav.replaced = []
		vi.spyOn(window.history, "replaceState").mockImplementation((_state, _title, url) => {
			nav.replaced.push(String(url))
		})
	})

	it("opens the chat for the professional and strips the one-shot param", async () => {
		nav.search = "action=message"
		render(page({ isLoggedIn: true }))
		expect(await screen.findByRole("dialog", { name: "chat" })).toHaveTextContent(
			"enp_1|Atty. Ana Cruz|enp"
		)
		expect(nav.replaced).toEqual(["/u/enp_1"])
	})

	it("keeps the chat open after the URL has been stripped and the page re-renders", async () => {
		nav.search = "action=message"
		const { rerender } = render(page({ isLoggedIn: true }))
		await screen.findByRole("dialog", { name: "chat" })
		nav.search = ""
		rerender(page({ isLoggedIn: true }))
		expect(screen.getByRole("dialog", { name: "chat" })).toBeInTheDocument()
	})

	it("does not open the chat for a guest or for the owner", async () => {
		nav.search = "action=message"
		const { unmount } = render(page({ isLoggedIn: false }))
		await waitFor(() => expect(nav.replaced).toHaveLength(1))
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
		unmount()
		nav.replaced = []
		render(page({ isLoggedIn: true, isOwner: true }))
		await waitFor(() => expect(nav.replaced).toHaveLength(1))
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
	})
})
