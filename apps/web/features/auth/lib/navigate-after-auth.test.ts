import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
	POST_LOGIN_REDIRECT_COOKIE,
	POST_LOGIN_REDIRECT_KEY,
} from "@/features/auth/lib/post-login-redirect"

import { navigateAfterAuth, navigateToMfa } from "./navigate-after-auth"

const mocks = vi.hoisted(() => ({
	emailMfaStatus: vi.fn(),
	authProfileMe: vi.fn(),
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: { getSession: vi.fn() },
}))

vi.mock("@/services/orpc/client", () => ({
	orpcClient: {
		emailMfa: { status: mocks.emailMfaStatus },
		authProfile: { me: mocks.authProfileMe },
	},
}))

vi.mock("@/features/partner-connect/lib/partner-referral", () => ({
	flushPartnerReferral: vi.fn(async () => undefined),
}))

function makeRouter() {
	return { replace: vi.fn(), push: vi.fn() } as unknown as AppRouterInstance & {
		replace: ReturnType<typeof vi.fn>
	}
}

function clearStoredRedirect() {
	sessionStorage.clear()
	document.cookie = `${POST_LOGIN_REDIRECT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`
}

const BOOKING_PATH =
	"/transactions?enpId=enp-1&enpName=Atty.+Test&upload=1&schedule=2026-10-26T09:30"

describe("navigateToMfa", () => {
	it.each([
		"/appointments/appointment-1/meeting?guest=invite%2Bopaque%2Ftoken%3D",
		"/appointments/appointment-1/qsign-sign?recipientId=slot-2&inviteToken=invite%2Bopaque%2Ftoken%3D&documentFileId=document-1",
		"/quicksign?recipientId=slot-2&inviteToken=invite%2Bopaque%2Ftoken%3D&projectId=project-1",
	])("returns a newly registered invitee to the exact invitation after MFA: %s", async path => {
		clearStoredRedirect()
		const router = makeRouter()
		mocks.emailMfaStatus.mockResolvedValue({ mfaVerified: false })
		await navigateToMfa(router, path)
		expect(router.replace).toHaveBeenLastCalledWith("/mfa")
		mocks.authProfileMe.mockResolvedValue({
			role: "client",
			termsAcceptedAt: "2026-01-01",
			identityStatus: "verified",
		})
		await navigateAfterAuth(router)
		expect(router.replace).toHaveBeenLastCalledWith(path)
	})
	beforeEach(() => {
		clearStoredRedirect()
		mocks.emailMfaStatus.mockReset()
		mocks.authProfileMe.mockReset()
	})

	it("persists the post-auth redirect before detouring to /mfa", async () => {
		// prepareFreshAuthSignIn() wiped the sessionStorage copy during sign-in; the /mfa
		// page later calls navigateAfterAuth(router, null) and must still find this path.
		mocks.emailMfaStatus.mockResolvedValue({ mfaVerified: false })
		const router = makeRouter()

		await navigateToMfa(router, BOOKING_PATH)

		expect(router.replace).toHaveBeenCalledWith("/mfa")
		expect(sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY)).toBe(BOOKING_PATH)
	})

	it("navigates straight to the redirect when MFA is already verified", async () => {
		mocks.emailMfaStatus.mockResolvedValue({ mfaVerified: true })
		mocks.authProfileMe.mockResolvedValue({
			role: "client",
			termsAcceptedAt: "2026-01-01T00:00:00.000Z",
			identityStatus: "verified",
		})
		const router = makeRouter()

		await navigateToMfa(router, BOOKING_PATH)

		expect(router.replace).toHaveBeenCalledWith(BOOKING_PATH)
	})

	it("sends a verified MFA session that still needs terms to /platform-entry", async () => {
		mocks.emailMfaStatus.mockResolvedValue({ mfaVerified: true })
		mocks.authProfileMe.mockResolvedValue({
			role: "client",
			termsAcceptedAt: null,
			identityStatus: "unverified",
		})
		const router = makeRouter()

		await navigateToMfa(router, BOOKING_PATH)

		expect(router.replace).toHaveBeenCalledWith("/platform-entry")
		expect(sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY)).toBe(BOOKING_PATH)
	})
})

describe("navigateAfterAuth", () => {
	beforeEach(() => {
		clearStoredRedirect()
		mocks.emailMfaStatus.mockReset()
		mocks.authProfileMe.mockReset()
	})

	it("consumes the stored redirect saved before the /mfa detour", async () => {
		// MFA success path: EmailMfaClient calls navigateAfterAuth(router, null).
		// Terms and identity have to be done, or the booking return stays stored for the platform-entry gate.
		sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, BOOKING_PATH)
		mocks.authProfileMe.mockResolvedValue({
			role: "client",
			termsAcceptedAt: "2026-01-01T00:00:00.000Z",
			identityStatus: "verified",
		})
		const router = makeRouter()

		await navigateAfterAuth(router, null)

		expect(router.replace).toHaveBeenCalledWith(BOOKING_PATH)
		expect(sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY)).toBeNull()
	})

	it("falls back to the role route when nothing was stored", async () => {
		mocks.authProfileMe.mockResolvedValue({ role: "client", hasEnpProfile: false })
		const router = makeRouter()

		await navigateAfterAuth(router, null)

		expect(router.replace).toHaveBeenCalledWith("/dashboard")
	})

	it("keeps a client with unfinished ENP setup on the dashboard", async () => {
		mocks.authProfileMe.mockResolvedValue({
			role: "client",
			hasEnpProfile: true,
			onboardingStep: "professional_profile",
		})
		const router = makeRouter()

		await navigateAfterAuth(router, null)

		expect(router.replace).toHaveBeenCalledWith("/dashboard")
	})

	it("sends the Operations Admin to the QChat inbox after login, not /dashboard (T-008)", async () => {
		mocks.authProfileMe.mockResolvedValue({ role: "maxwell" })
		const router = makeRouter()

		await navigateAfterAuth(router, null)

		expect(router.replace).toHaveBeenCalledWith("/admin/messages")
	})

	it("still sends a super admin to the admin home", async () => {
		mocks.authProfileMe.mockResolvedValue({ role: "super_admin" })
		const router = makeRouter()

		await navigateAfterAuth(router, null)

		expect(router.replace).toHaveBeenCalledWith("/admin")
	})

	it("detours to /platform-entry when authProfile.me fails after sign-in, keeping the return", async () => {
		const profileReturn = "/u/enp_1?action=book&purpose=consultation"
		sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, profileReturn)
		mocks.authProfileMe.mockRejectedValue(new Error("me unavailable"))
		const router = makeRouter()

		await navigateAfterAuth(router, null)

		expect(router.replace).toHaveBeenCalledWith("/platform-entry")
		expect(sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY)).toBe(profileReturn)
	})

	it("detours to /platform-entry when authProfile.me is missing terms/identity fields", async () => {
		sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, BOOKING_PATH)
		mocks.authProfileMe.mockResolvedValue({ role: "client" })
		const router = makeRouter()

		await navigateAfterAuth(router, null)

		expect(router.replace).toHaveBeenCalledWith("/platform-entry")
		expect(sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY)).toBe(BOOKING_PATH)
	})

	it("detours Message return to /platform-entry when terms are incomplete", async () => {
		const messageReturn = "/u/enp_1?action=message"
		sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, messageReturn)
		mocks.authProfileMe.mockResolvedValue({
			role: "client",
			termsAcceptedAt: null,
			identityStatus: "unverified",
		})
		const router = makeRouter()

		await navigateAfterAuth(router, null)

		expect(router.replace).toHaveBeenCalledWith("/platform-entry")
		expect(sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY)).toBe(messageReturn)
	})

	it("returns to Message after platform entry is already satisfied", async () => {
		const messageReturn = "/u/enp_1?action=message"
		sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, messageReturn)
		mocks.authProfileMe.mockResolvedValue({
			role: "client",
			termsAcceptedAt: "2026-01-01T00:00:00.000Z",
			identityStatus: "verified",
		})
		const router = makeRouter()

		await navigateAfterAuth(router, null)

		expect(router.replace).toHaveBeenCalledWith(messageReturn)
		expect(sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY)).toBe(messageReturn)
	})
})
