import { render, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AuthRoutesShell } from "./auth-routes-shell"

const mocks = vi.hoisted(() => ({
	clearBetterAuthBrowserState: vi.fn(),
	ensureGuestAuthOrNavigate: vi.fn(),
	navigateAfterAuth: vi.fn(),
	routerReplace: vi.fn(),
	useQuery: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	usePathname: () => "/login",
	useRouter: () => ({
		replace: mocks.routerReplace,
	}),
	useSearchParams: () => new URLSearchParams(),
}))

vi.mock("@tanstack/react-query", () => ({
	useQuery: mocks.useQuery,
}))

vi.mock("@/features/auth/api/session.hooks", () => ({
	sessionOptions: {
		queryKey: ["session"],
		queryFn: vi.fn(),
	},
}))

vi.mock("@/features/auth/components/full-page-social-auth", () => ({
	FullPageSocialAuth: () => <div data-testid="social-auth" />,
}))

vi.mock("@/features/auth/lib/navigate-after-auth", () => ({
	ensureGuestAuthOrNavigate: mocks.ensureGuestAuthOrNavigate,
}))

vi.mock("@/features/auth/lib/clear-better-auth-cookies", () => ({
	clearBetterAuthBrowserState: mocks.clearBetterAuthBrowserState,
}))

describe("AuthRoutesShell", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.ensureGuestAuthOrNavigate.mockResolvedValue(false)
	})

	it("uses a document reload when an existing session is detected", async () => {
		mocks.useQuery.mockReturnValue({
			data: { user: { id: "user-1" } },
			isPending: false,
		})

		render(<AuthRoutesShell />)

		await waitFor(() => {
			expect(mocks.ensureGuestAuthOrNavigate).toHaveBeenCalledWith(expect.anything(), null, {
				documentReload: true,
			})
		})
	})

	it("shows the sign-in form when the client session is stale", async () => {
		mocks.ensureGuestAuthOrNavigate.mockResolvedValue(true)
		mocks.useQuery.mockReturnValue({
			data: { user: { id: "stale-user" } },
			isPending: false,
		})

		const { findByTestId } = render(<AuthRoutesShell />)

		expect(await findByTestId("social-auth")).toBeInTheDocument()
		expect(mocks.clearBetterAuthBrowserState).toHaveBeenCalled()
	})
})
