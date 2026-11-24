"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion, useReducedMotion } from "motion/react"

import { brand } from "@/core/brand/brand"
import { Logo } from "@/core/components/logo"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import {
	useAcceptEnpClientInviteMutation,
	useEnpClientInviteResolveQuery,
} from "@/features/enp-client-invite/api/enp-client-invite.hooks"
import {
	bookAppointmentsUploadHref,
	writeEnpClientInviteTarget,
} from "@/features/enp-client-invite/lib/enp-client-invite-target"

const BOOK_APPOINTMENTS_PATH = "/transactions"

type InviteErrorKind = "missing" | "unavailable" | "firm" | "unknown"

function errorText(error: unknown): string {
	if (error instanceof Error && error.message.trim()) return error.message.trim()
	if (error && typeof error === "object" && "message" in error) {
		const message = error.message
		if (typeof message === "string" && message.trim()) return message.trim()
	}
	return ""
}

function inviteErrorKind(error: unknown): InviteErrorKind {
	const message = errorText(error)
	if (/invite not found/i.test(message)) return "missing"
	if (message.includes("not available for client uploads")) return "unavailable"
	if (message.includes("firm notary") || message.includes("law firm invite")) return "firm"
	return "unknown"
}

function failureCopy(kind: InviteErrorKind, signedIn: boolean): { title: string; body: string } {
	if (kind === "unavailable") {
		return {
			title: "This notary isn't taking uploads",
			body: signedIn
				? "They aren't available for client uploads right now. You can choose another notary and upload your document."
				: "They aren't available for client uploads right now. Create a free account or sign in, then choose another notary.",
		}
	}
	if (kind === "firm") {
		return {
			title: "This link is for a law firm",
			body: signedIn
				? "Ask them for their law firm invite link. You can also choose a notary and upload on your own."
				: "Ask them for their law firm invite link. You can also create a free account or sign in and choose a notary yourself.",
		}
	}
	if (kind === "unknown") {
		return {
			title: "We couldn't open this link",
			body: "Check your connection and try again. You can also continue and choose a notary yourself.",
		}
	}
	return {
		title: "This link isn't available",
		body: signedIn
			? "It may be expired, mistyped, or no longer active. You can still choose a notary and upload your document."
			: `It may be expired, mistyped, or no longer active. Create a free ${brand.shortName} account or sign in, then choose a notary and upload your document.`,
	}
}

const fadeUp = {
	hidden: { opacity: 0, y: 18 },
	visible: {
		opacity: 1,
		y: 0,
		transition: { duration: 0.45, ease: "easeOut" as const },
	},
}

function EnpAvatar({ name, photoUrl }: { name: string; photoUrl: string | null }) {
	const initials = name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map(part => part[0]?.toUpperCase() ?? "")
		.join("")

	if (photoUrl) {
		return (
			// Profile images may be absolute CDN URLs — plain img avoids next/image remote config.
			// eslint-disable-next-line @next/next/no-img-element
			<img
				src={photoUrl}
				alt={`${name} profile`}
				className="size-20 rounded-2xl object-cover shadow-md ring-1 ring-black/5"
			/>
		)
	}

	return (
		<div
			aria-hidden
			className="from-primary/90 to-primary text-primary-foreground flex size-20 items-center justify-center rounded-2xl bg-linear-to-br text-2xl font-semibold tracking-wide shadow-md"
		>
			{initials || "?"}
		</div>
	)
}

function AccountChoices({
	registerHref,
	loginHref,
	registerLabel = "Create account & upload",
}: {
	registerHref: Route
	loginHref: Route
	registerLabel?: string
}) {
	return (
		<div className="flex flex-col gap-2.5">
			<Link
				href={registerHref}
				className={cn(buttonVariants({ size: "lg" }), "h-11 w-full text-base")}
			>
				{registerLabel}
			</Link>
			<Link
				href={loginHref}
				className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 w-full text-base")}
			>
				Already have an account? Sign in
			</Link>
		</div>
	)
}

export function EnpClientInviteJoinContent({ token }: { token: string }) {
	const router = useRouter()
	const reduceMotion = useReducedMotion()
	const resolveQ = useEnpClientInviteResolveQuery(token)
	const acceptM = useAcceptEnpClientInviteMutation()
	const { data: session, isPending: sessionPending } = authClient.useSession()
	const invite = resolveQ.data
	const directoryJoinStarted = React.useRef(false)

	const joinPath = `/join/enp/${encodeURIComponent(token)}`
	const redirectParam = encodeURIComponent(joinPath)
	const bookingRedirect = encodeURIComponent(BOOK_APPOINTMENTS_PATH)
	const registerHref = `/register?redirect=${redirectParam}` as Route
	const loginHref = `/login?redirect=${redirectParam}` as Route
	const fallbackRegisterHref = `/register?redirect=${bookingRedirect}` as Route
	const fallbackLoginHref = `/login?redirect=${bookingRedirect}` as Route
	const bookAppointmentsHref = BOOK_APPOINTMENTS_PATH as Route
	const signedIn = Boolean(session?.user)
	const failureKind = resolveQ.isError ? inviteErrorKind(resolveQ.error) : null
	const failure = failureKind ? failureCopy(failureKind, !sessionPending && signedIn) : null

	const continueToUpload = React.useCallback(() => {
		if (!invite) return
		const target = {
			enpId: invite.enpId,
			enpDisplayName: invite.enpDisplayName,
			inviteToken: invite.token,
		}
		writeEnpClientInviteTarget(target)
		const uploadHref = bookAppointmentsUploadHref(target)
		// A session can exist with MFA still pending — the site layout then bounces this
		// push to bare /mfa, dropping the upload query. Persist the destination so MFA
		// success returns the client to this notary's upload instead of the dashboard.
		savePostLoginRedirect(uploadHref)
		router.push(uploadHref as Route)
	}, [invite, router])

	React.useEffect(() => {
		if (!invite || sessionPending) return
		if (!session?.user) return
		if (directoryJoinStarted.current) return
		directoryJoinStarted.current = true

		void acceptM
			.mutateAsync({ token: invite.token })
			.catch(() => {
				// Directory join is best-effort; upload still proceeds with the locked ENP.
			})
			.finally(() => {
				continueToUpload()
			})
		// acceptM is stable enough for a one-shot join; ref guards against re-entry.
		// eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot directory join on sign-in
	}, [continueToUpload, invite, session?.user, sessionPending])

	return (
		<div className="relative flex min-h-screen flex-col overflow-hidden">
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--primary)_18%,transparent),transparent_55%),radial-gradient(ellipse_at_bottom_right,color-mix(in_oklab,var(--primary)_10%,transparent),transparent_45%)]"
			/>
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 [background-image:linear-gradient(to_right,color-mix(in_oklab,var(--foreground)_6%,transparent)_1px,transparent_1px),linear-gradient(to_bottom,color-mix(in_oklab,var(--foreground)_6%,transparent)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)] [background-size:48px_48px] opacity-[0.35]"
			/>

			<header className="relative z-10 flex items-center justify-between px-6 py-5 sm:px-10">
				<Logo size="sm" href={"/" as Route} />
				<p className="text-muted-foreground hidden text-sm sm:block">Direct notary upload</p>
			</header>

			<main className="relative z-10 flex flex-1 items-center justify-center px-4 pt-4 pb-16">
				<motion.div
					className="w-full max-w-md"
					initial={reduceMotion ? false : "hidden"}
					animate="visible"
					variants={fadeUp}
				>
					<div className="bg-card/90 border-border/70 overflow-hidden rounded-3xl border shadow-[0_24px_80px_-32px_rgba(0,0,0,0.35)] backdrop-blur-md">
						<div className="from-primary/12 via-primary/5 flex flex-col items-center gap-4 bg-linear-to-b to-transparent px-6 pt-8 pb-2 text-center sm:px-8">
							{resolveQ.isPending ? (
								<div className="bg-muted size-20 animate-pulse rounded-2xl" />
							) : invite ? (
								<EnpAvatar name={invite.enpDisplayName} photoUrl={invite.photoUrl} />
							) : (
								<div className="bg-primary/10 text-primary flex size-20 items-center justify-center rounded-2xl">
									<HugeiconsIcon
										icon={InformationCircleIcon}
										className="size-9"
										strokeWidth={1.75}
									/>
								</div>
							)}

							<div className="space-y-1.5">
								<p className="text-muted-foreground text-xs font-medium tracking-[0.14em] uppercase">
									{failure ? "Direct notary upload" : "Send documents to"}
								</p>
								<h1 className="font-montserrat text-foreground text-2xl font-semibold tracking-tight sm:text-[1.7rem]">
									{failure?.title ?? invite?.enpDisplayName ?? "Notary"}
								</h1>
								{invite ? (
									<p className="text-muted-foreground mx-auto max-w-sm text-sm leading-relaxed">
										Your upload goes directly to this notary.
									</p>
								) : failure ? (
									<p className="text-muted-foreground mx-auto max-w-sm text-sm leading-relaxed">
										{failure.body}
									</p>
								) : null}
							</div>
						</div>

						<div className="space-y-5 px-6 py-7 sm:px-8">
							{invite && !signedIn ? (
								<div className="space-y-4">
									<p className="text-muted-foreground text-center text-sm leading-relaxed">
										Sign in or create a free {brand.shortName} account to upload your document to{" "}
										<span className="text-foreground font-medium">{invite.enpDisplayName}</span>.
									</p>
									<AccountChoices registerHref={registerHref} loginHref={loginHref} />
								</div>
							) : null}

							{invite && signedIn ? (
								<div className="space-y-3 text-center">
									<p className="text-muted-foreground text-sm">Opening your upload…</p>
									<Button
										type="button"
										size="lg"
										className="h-11 w-full text-base"
										onClick={continueToUpload}
									>
										Continue to upload
									</Button>
								</div>
							) : null}

							{failure ? (
								<div className="space-y-3">
									{failureKind === "unknown" ? (
										<Button
											type="button"
											variant="outline"
											size="lg"
											className="h-11 w-full text-base"
											disabled={resolveQ.isFetching}
											onClick={() => {
												void resolveQ.refetch()
											}}
										>
											Try again
										</Button>
									) : null}
									{sessionPending ? (
										<div className="bg-muted h-24 animate-pulse rounded-xl" />
									) : signedIn ? (
										<Link
											href={bookAppointmentsHref}
											className={cn(buttonVariants({ size: "lg" }), "h-11 w-full text-base")}
										>
											Choose a notary and upload
										</Link>
									) : (
										<AccountChoices
											registerHref={fallbackRegisterHref}
											loginHref={fallbackLoginHref}
											registerLabel="Create account"
										/>
									)}
								</div>
							) : null}
						</div>
					</div>
				</motion.div>
			</main>
		</div>
	)
}
