import { describe, expect, it, vi } from "vitest"

import TalkToSalesPage from "./page"

const redirectMock = vi.hoisted(() => vi.fn((href: string) => {
	throw new Error(`redirect:${href}`)
}))
const resolveProtectedSessionMock = vi.hoisted(() => vi.fn())

vi.mock("next/navigation", () => ({
	redirect: redirectMock,
}))

vi.mock("@/services/better-auth/auth-server", () => ({
	resolveProtectedSession: resolveProtectedSessionMock,
}))

vi.mock("@/features/home/talk-to-sales-content", () => ({
	TalkToSalesContent: () => null,
}))

vi.mock("@/features/auth/components/session-recovery-shell", () => ({
	SessionRecoveryShell: ({ children }: { children: React.ReactNode }) => children,
}))

describe("TalkToSalesPage", () => {
	it("requires sign-in before opening sales communication", async () => {
		resolveProtectedSessionMock.mockResolvedValueOnce({ kind: "unauthenticated" })

		await expect(TalkToSalesPage()).rejects.toThrow(
			"redirect:/login?intent=signin&redirect=%2Ftalk-to-sales"
		)

		expect(redirectMock).toHaveBeenCalledWith(
			"/login?intent=signin&redirect=%2Ftalk-to-sales"
		)
	})

	it("sends authenticated users to QChat with sales intent", async () => {
		resolveProtectedSessionMock.mockResolvedValueOnce({
			kind: "authenticated",
			session: { user: { id: "user-1" } },
		})

		await expect(TalkToSalesPage()).rejects.toThrow("redirect:/messages?support=sales")

		expect(redirectMock).toHaveBeenCalledWith("/messages?support=sales")
	})
})
