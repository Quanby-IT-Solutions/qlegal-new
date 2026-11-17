import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { navigateAfterAuth, navigateToMfa } from "@/features/auth/lib/navigate-after-auth"
import {
	peekPostLoginRedirect,
	POST_LOGIN_REDIRECT_COOKIE,
	readPostLoginRedirectFromQuery,
	savePostLoginRedirect,
} from "@/features/auth/lib/post-login-redirect"
import { consultationAuthHref } from "@/features/consultation/lib/consultation-booking"

import {
	parsePublicProfileIntent,
	publicProfileBookReturnHref,
	publicProfileMessageAuthPath,
} from "./public-profile-links"

/**
 * The whole return trip, with the real helpers: the link the Message / Sign up buttons build, the
 * login page reading `?redirect=`, the stored copy, the post-auth navigation (with and without an
 * /mfa detour) and the intent the profile page parses at the end. The inner `?action=` and its
 * companions must survive every hop.
 */

const mocks = vi.hoisted(() => ({ emailMfaStatus: vi.fn(), authProfileMe: vi.fn() }))
vi.mock("@/services/better-auth/auth-client", () => ({ authClient: { getSession: vi.fn() } }))
vi.mock("@/services/orpc/client", () => ({
	orpcClient: {
		emailMfa: { status: mocks.emailMfaStatus },
		authProfile: { me: mocks.authProfileMe },
	},
}))
vi.mock("@/features/partner-connect/lib/partner-referral", () => ({
	flushPartnerReferral: vi.fn(async () => undefined),
}))

const offers = { notarization: true, consultation: true }

function router() {
	return { replace: vi.fn(), push: vi.fn() } as unknown as AppRouterInstance & {
		replace: ReturnType<typeof vi.fn>
	}
}

/** What the login page sees: the browser parses the link's query string. */
function loginPageRedirect(authLink: string) {
	const url = new URL(authLink, "https://app.test")
	return readPostLoginRedirectFromQuery(url.searchParams)
}

beforeEach(() => {
	sessionStorage.clear()
	document.cookie = `${POST_LOGIN_REDIRECT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`
	mocks.emailMfaStatus.mockReset()
	mocks.authProfileMe.mockReset()
	mocks.authProfileMe.mockResolvedValue({
		role: "client",
		termsAcceptedAt: "x",
		identityStatus: "verified",
	})
})

describe("Message: guest -> sign-in -> back on the page", () => {
	const link = publicProfileMessageAuthPath("enp_1")

	it("encodes the inner query so the login page gets it whole", () => {
		expect(link).toBe("/login?redirect=%2Fu%2Fenp_1%3Faction%3Dmessage")
		expect(loginPageRedirect(link)).toBe("/u/enp_1?action=message")
	})

	it("also survives a hand-typed, unencoded redirect (/login?redirect=/u/{id}?action=message)", () => {
		expect(loginPageRedirect("/login?redirect=/u/enp_1?action=message")).toBe(
			"/u/enp_1?action=message"
		)
	})

	it("is stored and sent back with the action intact", async () => {
		const target = loginPageRedirect(link)!
		savePostLoginRedirect(target)
		expect(peekPostLoginRedirect()).toBe("/u/enp_1?action=message")
		const r = router()
		await navigateAfterAuth(r, target)
		expect(r.replace).toHaveBeenCalledWith("/u/enp_1?action=message")
		// Kept until the page has opened the chat.
		expect(peekPostLoginRedirect()).toBe("/u/enp_1?action=message")
	})

	it("survives the /mfa detour", async () => {
		const target = loginPageRedirect(link)!
		mocks.emailMfaStatus.mockResolvedValue({ mfaVerified: false })
		const first = router()
		await navigateToMfa(first, target)
		expect(first.replace).toHaveBeenCalledWith("/mfa")
		mocks.emailMfaStatus.mockResolvedValue({ mfaVerified: true })
		const second = router()
		await navigateAfterAuth(second, null)
		expect(second.replace).toHaveBeenCalledWith("/u/enp_1?action=message")
	})

	it("is read back as the message intent on the page", () => {
		const search = new URL("/u/enp_1?action=message", "https://app.test").searchParams
		expect(parsePublicProfileIntent(search, offers)).toEqual({
			action: "message",
			purpose: null,
			slot: null,
		})
	})
})

describe("Book: guest -> sign-up or sign-in from the dialog -> back on the page", () => {
	const returnHref = publicProfileBookReturnHref({
		userId: "enp_1",
		purpose: "notarization",
		scheduledAtIso: "2026-11-17T02:00:00.000Z",
	})

	it.each(["login", "register"] as const)(
		"keeps action, purpose and slot through %s",
		async kind => {
			const target = loginPageRedirect(consultationAuthHref(kind, returnHref))!
			const url = new URL(target, "https://app.test")
			expect(url.pathname).toBe("/u/enp_1")
			expect(parsePublicProfileIntent(url.searchParams, offers)).toEqual({
				action: "book",
				purpose: "notarization",
				slot: "2026-11-17T02:00:00.000Z",
			})
			savePostLoginRedirect(target)
			const r = router()
			await navigateAfterAuth(r, target)
			const landed = new URL(r.replace.mock.calls[0]![0] as string, "https://app.test")
			expect(parsePublicProfileIntent(landed.searchParams, offers)).toMatchObject({
				action: "book",
			})
		}
	)
})
