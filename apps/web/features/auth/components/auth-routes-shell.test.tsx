import { render, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AuthRoutesShell } from "./auth-routes-shell"

const mocks = vi.hoisted(() => ({
	navigateAfterAuth: vi.fn(),
	routerReplace: vi.fn(),
	useSession: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	usePathname: () => "/login",
	useRouter: () => ({
		replace: mocks.routerReplace,
	}),
	useSearchParams: () => new URLSearchParams(),
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: {
		useSession: mocks.useSession,
	},
}))

vi.mock("@/features/auth/components/full-page-social-auth", () => ({
	FullPageSocialAuth: () => <div data-testid="social-auth" />,
}))

vi.mock("@/features/auth/lib/navigate-after-auth", () => ({
	navigateAfterAuth: mocks.navigateAfterAuth,
}))

describe("AuthRoutesShell", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it("uses a document reload when an existing session is detected", async () => {
		mocks.useSession.mockReturnValue({
			data: { user: { id: "user-1" } },
			isPending: false,
		})

		render(<AuthRoutesShell />)

		await waitFor(() => {
			expect(mocks.navigateAfterAuth).toHaveBeenCalledWith(expect.anything(), null, {
				documentReload: true,
			})
		})
	})
})
