"use client"

import type { ReactNode } from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { Logo } from "@/core/components/logo"
import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { authClient } from "@/services/better-auth/auth-client"
import {
	useAcceptEnterpriseLinkInviteMutation,
	useDeclineEnterpriseLinkInviteMutation,
	useEnterpriseLinkInviteResolveQuery,
} from "@/features/enterprises/api/enterprises.hooks"

/** §6.2 "This link can't be completed. {reason}." — the reason always ends in one full stop. */
export function linkReasonSentence(reason: string | null): string {
	const text = reason?.trim() ?? ""
	if (!text) return "Ask the enterprise admin to send a new invite."
	return /[.!?]$/.test(text) ? text : `${text}.`
}

/** §6.2 `/join/enterprise-link/{token}`: the signed-in owner of a root enterprise decides. */
export function EnterpriseLinkJoinContent({ token }: { token: string }) {
	const router = useRouter()
	const session = authClient.useSession()
	const signedIn = Boolean(session.data?.user)
	const resolveQ = useEnterpriseLinkInviteResolveQuery(token, signedIn)
	const accept = useAcceptEnterpriseLinkInviteMutation()
	const decline = useDeclineEnterpriseLinkInviteMutation()
	const loginHref =
		`/login?redirect=${encodeURIComponent(`/join/enterprise-link/${token}`)}` as Route
	const invite = resolveQ.data
	const user = session.data?.user

	async function handleAccept() {
		try {
			const result = await accept.mutateAsync(token)
			toast.success(`${result.childName ?? "Your enterprise"} is now under ${result.parentName}.`)
			router.replace("/admin/enterprises" as Route)
			router.refresh()
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "This link can't be completed."))
		}
	}

	async function handleDecline() {
		try {
			await decline.mutateAsync(token)
			toast.success("Invite declined")
			router.replace("/dashboard" as Route)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Failed to decline the invite"))
		}
	}

	async function switchAccount() {
		await authClient.signOut()
		router.replace(loginHref)
	}

	let content: ReactNode
	if (session.isPending || (signedIn && resolveQ.isPending)) {
		content = <p className="text-muted-foreground text-sm">Loading invite…</p>
	} else if (!signedIn) {
		content = (
			<>
				<h1 className="text-foreground text-xl font-semibold">Department invite</h1>
				<p className="text-muted-foreground text-sm">
					An enterprise invited yours to link as a department. Sign in as the enterprise owner to
					review it. Nothing changes unless you accept.
				</p>
				<Button render={<Link href={loginHref} />}>Sign in to review this invite</Button>
			</>
		)
	} else if (resolveQ.isError || !invite) {
		content = (
			<>
				<h1 className="text-xl font-semibold text-red-700 dark:text-red-300">
					This invite is no longer valid.
				</h1>
				<p className="text-muted-foreground text-sm">Ask the enterprise admin to send a new one.</p>
			</>
		)
	} else if (invite.status === "expired") {
		content = (
			<>
				<h1 className="text-xl font-semibold text-red-700 dark:text-red-300">
					This invite has expired.
				</h1>
				<p className="text-muted-foreground text-sm">
					Ask the {invite.parentName} admin to send a new one.
				</p>
			</>
		)
	} else if (invite.status !== "pending") {
		content = (
			<h1 className="text-xl font-semibold text-red-700 dark:text-red-300">
				This invite is no longer valid.
			</h1>
		)
	} else if (!invite.canAccept && !invite.childId) {
		content = (
			<>
				<h1 className="text-foreground text-xl font-semibold">
					This invite is for the owner of a root enterprise.
				</h1>
				<p className="text-muted-foreground text-sm">
					You&apos;re signed in as {user?.email}. Sign in with the invited account to continue.
				</p>
				<Button variant="outline" onClick={() => void switchAccount()}>
					Sign out and switch account
				</Button>
			</>
		)
	} else if (!invite.canAccept) {
		content = (
			<>
				<h1 className="text-foreground text-xl font-semibold">
					This link can&apos;t be completed.
				</h1>
				<p role="alert" className="text-sm text-red-700 dark:text-red-300">
					{linkReasonSentence(invite.reason)}
				</p>
			</>
		)
	} else {
		const child = invite.childName ?? "your enterprise"
		const parent = invite.parentName
		content = (
			<>
				<div className="space-y-1">
					<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
						Department invite
					</p>
					<h1 className="text-foreground text-xl font-semibold text-balance">
						Link {child} under {parent}?
					</h1>
				</div>
				{/* §6.2 body: one sentence pair, names emphasised so they never read as a control. */}
				<p data-testid="link-invite-body" className="text-muted-foreground text-sm leading-relaxed">
					<strong className="text-foreground font-medium">{parent}</strong>
					{"'s clients will be able to book your notaries. "}
					<strong className="text-foreground font-medium">{parent}</strong>
					{"'s admin will be able to manage "}
					<strong className="text-foreground font-medium">{child}</strong>.
				</p>
				<div
					data-testid="link-invite-session"
					className="bg-muted/40 border-border rounded-lg border p-3 text-sm"
				>
					<p className="text-foreground font-medium">Signed in as {user?.name || user?.email}</p>
					<p className="text-muted-foreground break-words">
						{user?.email} · owner of {child}
					</p>
				</div>
				<div
					role="group"
					aria-label="Respond to this invite"
					className="border-border flex flex-wrap justify-end gap-2 border-t pt-4"
				>
					<Button
						variant="outline"
						disabled={decline.isPending || accept.isPending}
						onClick={() => void handleDecline()}
					>
						Decline
					</Button>
					<Button
						disabled={accept.isPending || decline.isPending}
						onClick={() => void handleAccept()}
					>
						{accept.isPending ? "Accepting…" : "Accept invite"}
					</Button>
				</div>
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
					{content}
				</div>
			</main>
		</div>
	)
}
