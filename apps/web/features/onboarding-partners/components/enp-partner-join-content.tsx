"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { motion, useReducedMotion } from "motion/react"

import { brand } from "@/core/brand/brand"
import { Logo } from "@/core/components/logo"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { useResolveOnboardingPartnerQuery } from "@/features/onboarding-partners/api/onboarding-partners.hooks"
import { setOnboardingPartnerCookie } from "@/features/onboarding-partners/lib/onboarding-partner-cookie"

const fadeUp = {
	hidden: { opacity: 0, y: 18 },
	visible: {
		opacity: 1,
		y: 0,
		transition: { duration: 0.45, ease: "easeOut" as const },
	},
}

export function EnpPartnerJoinContent({ token }: { token: string }) {
	const reduceMotion = useReducedMotion()
	const resolveQ = useResolveOnboardingPartnerQuery(token)
	const { data: session } = authClient.useSession()
	const partner = resolveQ.data

	React.useEffect(() => {
		if (!partner?.slug) return
		setOnboardingPartnerCookie(partner.slug, true)
	}, [partner?.slug])

	const signedIn = Boolean(session?.user)
	const applyHref = "/dashboard" as Route
	const registerHref = `/register?redirect=${encodeURIComponent("/dashboard")}` as Route
	const loginHref = `/login?redirect=${encodeURIComponent("/dashboard")}` as Route

	return (
		<div className="bg-background relative flex min-h-screen flex-col">
			<header className="border-border/70 flex h-14 items-center justify-between px-4 sm:px-6">
				<Logo href={"/" as Route} text={brand.shortName} size="sm" />
			</header>

			<main className="relative mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-10 sm:px-6">
				{resolveQ.isPending ? (
					<p className="text-muted-foreground text-sm">Looking up partner…</p>
				) : resolveQ.isError || !partner ? (
					<div className="space-y-4">
						<h1 className="text-2xl font-semibold tracking-tight">Partner link not found</h1>
						<p className="text-muted-foreground text-sm">
							This promo QR or join link is invalid or no longer active. You can still apply as an
							ENP through {brand.shortName} and choose a partner group.
						</p>
						<Link href={"/dashboard" as Route} className={cn(buttonVariants())}>
							Go to {brand.shortName}
						</Link>
					</div>
				) : (
					<motion.div
						className="space-y-6"
						initial={reduceMotion ? false : "hidden"}
						animate="visible"
						variants={fadeUp}
					>
						<p className="text-primary border-primary/20 bg-primary/10 inline-flex rounded-full border px-3 py-1 text-xs font-semibold tracking-wide uppercase">
							ENP partner onboarding
						</p>
						<div className="space-y-2">
							<h1 className="text-3xl font-bold tracking-tight text-balance">
								Join {brand.shortName} with {partner.displayName}
							</h1>
							<p className="text-muted-foreground text-sm leading-relaxed">
								{brand.shortName} is the ENP onboarding hub. Your partner group is already assigned
								to <span className="text-foreground font-medium">{partner.displayName}</span>. Sign
								in (or create an account), then choose <strong>Apply as ENP</strong> to continue.
							</p>
						</div>
						<div className="flex flex-col gap-2 sm:flex-row">
							{signedIn ? (
								<Link href={applyHref} className={cn(buttonVariants(), "justify-center")}>
									Continue to dashboard
								</Link>
							) : (
								<>
									<Link href={registerHref} className={cn(buttonVariants(), "justify-center")}>
										Create account
									</Link>
									<Link
										href={loginHref}
										className={cn(buttonVariants({ variant: "outline" }), "justify-center")}
									>
										Sign in
									</Link>
								</>
							)}
						</div>
						<p className="text-muted-foreground text-xs">
							Volume credit for {partner.displayName} is recorded when you complete ENP signup on
							{brand.shortName}.
						</p>
					</motion.div>
				)}
			</main>
		</div>
	)
}
