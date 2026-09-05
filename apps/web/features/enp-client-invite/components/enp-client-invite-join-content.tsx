"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { motion, useReducedMotion } from "motion/react"

import { Logo } from "@/core/components/logo"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { useEnpClientInviteResolveQuery } from "@/features/enp-client-invite/api/enp-client-invite.hooks"
import {
	bookAppointmentsUploadHref,
	writeEnpClientInviteTarget,
} from "@/features/enp-client-invite/lib/enp-client-invite-target"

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

export function EnpClientInviteJoinContent({ token }: { token: string }) {
	const router = useRouter()
	const reduceMotion = useReducedMotion()
	const resolveQ = useEnpClientInviteResolveQuery(token)
	const { data: session, isPending: sessionPending } = authClient.useSession()
	const invite = resolveQ.data

	const joinPath = `/join/enp/${encodeURIComponent(token)}`
	const redirectParam = encodeURIComponent(joinPath)
	const registerHref = `/register?redirect=${redirectParam}` as Route
	const loginHref = `/login?redirect=${redirectParam}` as Route

	const continueToUpload = React.useCallback(() => {
		if (!invite) return
		const target = { enpId: invite.enpId, enpDisplayName: invite.enpDisplayName }
		writeEnpClientInviteTarget(target)
		router.push(bookAppointmentsUploadHref(target) as Route)
	}, [invite, router])

	React.useEffect(() => {
		if (!invite || sessionPending) return
		if (!session?.user) return
		continueToUpload()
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
								<div className="bg-destructive/10 text-destructive flex size-20 items-center justify-center rounded-2xl text-2xl font-semibold">
									!
								</div>
							)}

							<div className="space-y-1.5">
								<p className="text-muted-foreground text-xs font-medium tracking-[0.14em] uppercase">
									Send documents to
								</p>
								<h1 className="font-montserrat text-foreground text-2xl font-semibold tracking-tight sm:text-[1.7rem]">
									{invite?.enpDisplayName ?? "Notary"}
								</h1>
								{invite ? (
									<p className="text-muted-foreground mx-auto max-w-sm text-sm leading-relaxed">
										Your upload goes directly to this notary — no marketplace claim or approval
										step.
									</p>
								) : null}
							</div>
						</div>

						<div className="space-y-5 px-6 py-7 sm:px-8">
							{resolveQ.isError ? (
								<p className="text-destructive bg-destructive/10 rounded-xl px-3 py-2.5 text-sm">
									{resolveQ.error instanceof Error
										? resolveQ.error.message
										: "This invite link is invalid or no longer available."}
								</p>
							) : null}

							{invite && !session?.user ? (
								<div className="space-y-4">
									<p className="text-muted-foreground text-center text-sm leading-relaxed">
										Sign in or create a free Quanby Legal account to upload your document to{" "}
										<span className="text-foreground font-medium">{invite.enpDisplayName}</span>.
									</p>
									<div className="flex flex-col gap-2.5">
										<Link
											href={registerHref}
											className={cn(buttonVariants({ size: "lg" }), "h-11 w-full text-base")}
										>
											Create account & upload
										</Link>
										<Link
											href={loginHref}
											className={cn(
												buttonVariants({ variant: "outline", size: "lg" }),
												"h-11 w-full text-base"
											)}
										>
											Already have an account? Sign in
										</Link>
									</div>
								</div>
							) : null}

							{invite && session?.user ? (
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
						</div>
					</div>
				</motion.div>
			</main>
		</div>
	)
}
