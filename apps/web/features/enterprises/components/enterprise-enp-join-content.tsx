"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { Logo } from "@/core/components/logo"
import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { authClient } from "@/services/better-auth/auth-client"
import {
	useClaimEnterpriseEnpInviteMutation,
	useEnterpriseEnpInviteResolveQuery,
} from "@/features/enterprises/api/enterprises.hooks"

export function EnterpriseEnpJoinContent({ token }: { token: string }) {
	const router = useRouter()
	const session = authClient.useSession()
	const resolveQ = useEnterpriseEnpInviteResolveQuery(token)
	const claim = useClaimEnterpriseEnpInviteMutation()
	const loginHref = `/login?redirect=${encodeURIComponent(`/join/enterprise/${token}`)}` as Route

	async function handleJoin() {
		try {
			const result = await claim.mutateAsync(token)
			toast.success(`You joined ${result.enterpriseName}`)
			// Hard navigation so firm membership / active workspace from the claim shows
			// immediately — soft replace left Personal until a full refresh.
			window.location.assign("/dashboard")
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Failed to join enterprise"))
		}
	}

	const enterprise = resolveQ.data
	const consent = enterprise?.consent ?? null
	const sessionEmail = session.data?.user?.email ?? ""

	async function switchAccount() {
		await authClient.signOut()
		router.replace(loginHref)
	}

	/** T-014 F3: a one-time transfer consent that can no longer be used by this viewer. */
	let consentBlock: React.ReactNode = null
	if (enterprise && consent?.state === "expired") {
		consentBlock = (
			<>
				<h1 className="text-xl font-semibold text-red-700 dark:text-red-300">
					This invite has expired.
				</h1>
				<p className="text-muted-foreground text-sm">
					Ask the {enterprise.name} admin to send a new one.
				</p>
			</>
		)
	} else if (enterprise && (consent?.state === "used" || consent?.state === "revoked")) {
		consentBlock = (
			<>
				<h1 className="text-xl font-semibold text-red-700 dark:text-red-300">
					This invite is no longer valid.
				</h1>
				<p className="text-muted-foreground text-sm">
					It was already used or replaced by a newer invite. Ask the {enterprise.name} admin if you
					still want to join.
				</p>
			</>
		)
	} else if (enterprise && consent?.forThisAccount === false) {
		consentBlock = (
			<>
				<h1 className="text-foreground text-xl font-semibold">This invite is for another email.</h1>
				<p className="text-muted-foreground text-sm">
					You&apos;re signed in as {sessionEmail}. This invite is for{" "}
					{consent.inviteEmail ?? "another account"}. Sign in with that account to accept.
				</p>
				<Button variant="outline" onClick={() => void switchAccount()}>
					Sign out and switch account
				</Button>
			</>
		)
	}

	return (
		<div className="flex min-h-screen flex-col">
			<header className="flex items-center justify-between px-6 py-5 sm:px-10">
				<Logo size="sm" href={"/" as Route} />
			</header>
			<main className="flex flex-1 items-center justify-center px-4 pb-16">
				<div className="bg-card w-full max-w-md space-y-4 rounded-3xl border p-8 shadow-sm">
					{resolveQ.isPending ? (
						<p className="text-muted-foreground text-sm">Loading invite…</p>
					) : null}
					{resolveQ.isError ? (
						<p className="text-destructive text-sm">
							This invite link is invalid or has been revoked.
						</p>
					) : null}
					{consentBlock}
					{enterprise && !consentBlock ? (
						<>
							<div className="space-y-1">
								<h1 className="text-xl font-semibold">Join {enterprise.name}</h1>
								<p className="text-muted-foreground text-sm">
									Signed-in electronic notaries can join this enterprise. Status:{" "}
									{enterprise.status}.
								</p>
							</div>
							{enterprise.currentEnterpriseName ? (
								<p className="text-foreground rounded-lg bg-amber-500/10 p-3 text-sm">
									You&apos;re currently in {enterprise.currentEnterpriseName}. Joining{" "}
									{enterprise.name} will move you out of {enterprise.currentEnterpriseName}. Your
									open jobs there can still finish.
								</p>
							) : null}
							{session.isPending ? (
								<p className="text-muted-foreground text-sm">Checking your session…</p>
							) : session.data?.user ? (
								<div className="flex flex-wrap gap-2">
									{enterprise.currentEnterpriseName ? (
										<Button variant="outline" onClick={() => router.replace("/dashboard" as Route)}>
											Decline
										</Button>
									) : null}
									<Button
										onClick={() => void handleJoin()}
										disabled={claim.isPending || enterprise.status !== "active"}
									>
										Join enterprise
									</Button>
								</div>
							) : (
								<Button render={<Link href={loginHref} />}>Sign in to join</Button>
							)}
						</>
					) : null}
				</div>
			</main>
		</div>
	)
}
