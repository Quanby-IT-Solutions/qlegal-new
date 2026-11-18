"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { authClient } from "@/services/better-auth/auth-client"
import { markGuestInviteAccountSwitch } from "@/features/auth/lib/guest-invite-account-switch"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { prepareFreshAuthSignIn } from "@/features/auth/lib/prepare-fresh-oauth-sign-in"

import {
	buildGuestMeetingPath,
	buildGuestSigninPath,
	buildGuestSignupPath,
} from "../lib/guest-session-url"
import { clearJoinPayload } from "../lib/livekit-join-storage"

interface GuestInviteAccountMismatchProps {
	appointmentId: string
	guestInviteToken?: string | null
	/** Masked invited address from the server (e.g. `j***@gmail.com`), when known. */
	invitedEmailMasked?: string
	/** The invited address already has an account: continue to sign-in instead of sign-up. */
	inviteeHasAccount: boolean
}

/**
 * Shown when a meeting invite link is opened while a different account is signed in.
 * The signed-in account is never seated; the visitor signs out and continues with the
 * invited email, and the invite link is kept as the post-auth destination.
 */
export function GuestInviteAccountMismatch({
	appointmentId,
	guestInviteToken,
	invitedEmailMasked,
	inviteeHasAccount,
}: GuestInviteAccountMismatchProps) {
	const { data: session } = authClient.useSession()
	const signedInEmail = session?.user?.email?.trim() || null
	const [busy, setBusy] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)

	const token = guestInviteToken?.trim() || ""
	const meetingPath = token
		? buildGuestMeetingPath(appointmentId, token)
		: `/appointments/${appointmentId}/meeting`

	async function signOutAndContinue() {
		setBusy(true)
		setError(null)
		try {
			clearJoinPayload(appointmentId)
			markGuestInviteAccountSwitch()
			await prepareFreshAuthSignIn()
			const after = await authClient.getSession()
			if (after.data?.user) {
				setError(
					"We could not sign you out. Sign out from your account menu, then open the invite link again."
				)
				return
			}
			// Sign-out can clear storage; set the switch mark and destination again afterwards.
			markGuestInviteAccountSwitch()
			savePostLoginRedirect(meetingPath)
			const next = token
				? inviteeHasAccount
					? buildGuestSigninPath(appointmentId, token)
					: buildGuestSignupPath(appointmentId, token)
				: `/${inviteeHasAccount ? "login" : "register"}?redirect=${encodeURIComponent(meetingPath)}`
			window.location.replace(next)
		} catch {
			setError("Something went wrong while signing you out. Please try again.")
		} finally {
			setBusy(false)
		}
	}

	return (
		<div className="mx-auto max-w-lg space-y-4 px-4 py-8">
			<h1 className="text-lg font-semibold tracking-tight">This invite is for someone else</h1>
			<p className="text-sm leading-relaxed">
				{invitedEmailMasked ? (
					<>
						This meeting invite was sent to <strong>{invitedEmailMasked}</strong>
					</>
				) : (
					"This meeting invite was sent to a different email address"
				)}
				{signedInEmail ? (
					<>
						, but you are signed in as <strong>{signedInEmail}</strong>.
					</>
				) : (
					", not to the account you are signed in with."
				)}
			</p>
			<p className="text-muted-foreground text-sm leading-relaxed">
				To join, sign out and continue with the invited email.{" "}
				{inviteeHasAccount
					? "That email already has an account, so you will sign in with it."
					: "You will create an account for that email."}{" "}
				You will come back to this meeting afterwards.
			</p>
			<div className="flex flex-wrap gap-2">
				<Button type="button" onClick={() => void signOutAndContinue()} disabled={busy}>
					{busy ? "Signing out…" : "Sign out and continue"}
				</Button>
				<Link href={"/dashboard" as Route} className={buttonVariants({ variant: "outline" })}>
					Go to my dashboard
				</Link>
			</div>
			{error ? <p className="text-destructive text-sm">{error}</p> : null}
		</div>
	)
}
