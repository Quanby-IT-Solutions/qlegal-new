import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
	peekPostLoginRedirect,
	savePostLoginRedirect,
} from "@/features/auth/lib/post-login-redirect"

import Page from "./page"

const mocks = vi.hoisted(() => ({ auth: vi.fn() }))
vi.mock("next/navigation", () => ({
	redirect: (url: string) => {
		throw new Error(url)
	},
}))
vi.mock("@/services/better-auth/auth-server", () => ({ resolveProtectedSession: mocks.auth }))
vi.mock("@/features/qsign-signing/components/qsign-meeting-sign-page", () => ({
	QsignMeetingSignPage: () => <div>Signing document</div>,
}))
vi.mock("@/features/auth/components/session-recovery-shell", () => ({
	SessionRecoveryShell: ({ children }: { children: React.ReactNode }) => children,
}))

describe("corrected signer invitation server entry", () => {
	beforeEach(() => {
		mocks.auth.mockReset()
		sessionStorage.clear()
	})
	it("requires signup before rendering the actual corrected-email invitation and retains exact token", async () => {
		mocks.auth.mockResolvedValue({ kind: "unauthenticated" })
		const query = {
			recipientId: "slot-2",
			inviteToken: "opaque+token/=&",
			documentFileId: "document-1",
		}
		const target = `/appointments/meeting-1/qsign-sign?${new URLSearchParams(query)}`
		await expect(
			Page({ params: Promise.resolve({ id: "meeting-1" }), searchParams: Promise.resolve(query) })
		).rejects.toThrow(`/register?redirect=${encodeURIComponent(target)}`)
		savePostLoginRedirect(target)
		expect(peekPostLoginRedirect()).toBe(target)
		expect(
			new URL(peekPostLoginRedirect()!, "https://app.test").searchParams.get("inviteToken")
		).toBe(query.inviteToken)
	})
	it("renders the signing page directly for an authenticated invitee", async () => {
		mocks.auth.mockResolvedValue({ kind: "authenticated", session: { user: { id: "client-2" } } })
		render(
			await Page({
				params: Promise.resolve({ id: "meeting-1" }),
				searchParams: Promise.resolve({ recipientId: "slot-2", inviteToken: "token" }),
			})
		)
		expect(screen.getByText("Signing document")).toBeInTheDocument()
	})
	it("keeps normal non-invitation signing links on login with the supported redirect parameter", async () => {
		mocks.auth.mockResolvedValue({ kind: "unauthenticated" })
		await expect(
			Page({
				params: Promise.resolve({ id: "meeting-1" }),
				searchParams: Promise.resolve({ documentFileId: "document-1" }),
			})
		).rejects.toThrow("/login?redirect=")
	})
})
