"use client"

import * as React from "react"

import {
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"

type DevLoginVariant = "admin" | "super-admin" | "secretary"

const VARIANT_CONFIG = {
	"admin": {
		title: "ENA sign-in",
		badge: "Electronic Notary Administrator",
		seedUser: "admin",
		description: "Sign in as an Electronic Notary Administrator for local development.",
		iconClassName: "border-amber-500/20 bg-amber-500/10 text-amber-500",
		badgeClassName: "border-amber-500/25 bg-amber-500/8 text-amber-600 dark:text-amber-400",
		calloutClassName: "border-amber-500/20 bg-amber-500/5",
		icon: (
			<svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
				<path
					strokeLinecap="round"
					strokeLinejoin="round"
					d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
				/>
			</svg>
		),
	},
	"super-admin": {
		title: "Super Admin sign-in",
		badge: "Super Admin",
		seedUser: "superadmin",
		description: "Platform super administrator access for local development.",
		iconClassName: "border-indigo-500/20 bg-indigo-500/10 text-indigo-400",
		badgeClassName: "border-indigo-500/25 bg-indigo-500/8 text-indigo-500 dark:text-indigo-300",
		calloutClassName: "border-indigo-500/20 bg-indigo-500/5",
		icon: (
			<svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
				<path
					strokeLinecap="round"
					strokeLinejoin="round"
					d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
				/>
			</svg>
		),
	},
	"secretary": {
		title: "Secretary sign-in",
		badge: "Secretary",
		seedUser: "secretary",
		description: "Secretary console access for local development.",
		iconClassName: "border-emerald-500/20 bg-emerald-500/10 text-emerald-500",
		badgeClassName: "border-emerald-500/25 bg-emerald-500/8 text-emerald-600 dark:text-emerald-400",
		calloutClassName: "border-emerald-500/20 bg-emerald-500/5",
		icon: (
			<svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
				<path
					strokeLinecap="round"
					strokeLinejoin="round"
					d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414A1 1 0 0119 9.414V19a2 2 0 01-2 2z"
				/>
			</svg>
		),
	},
} as const

export function LandingDevLoginDialogShell({
	variant,
	children,
}: {
	variant: DevLoginVariant
	children: React.ReactNode
}) {
	const config = VARIANT_CONFIG[variant]

	return (
		<DialogContent className="border-border/70 bg-card gap-0 overflow-hidden rounded-xl border p-0 shadow-xl sm:max-w-md">
			<DialogHeader className="border-border/60 space-y-3 border-b px-5 pb-4 pt-5 text-left">
				<div className="flex items-start gap-3 pr-8">
					<span
						className={cn(
							"flex size-9 shrink-0 items-center justify-center rounded-lg border",
							config.iconClassName
						)}
					>
						{config.icon}
					</span>
					<div className="min-w-0 space-y-1.5">
						<div className="flex flex-wrap items-center gap-2">
							<DialogTitle className="text-base font-semibold tracking-tight">
								{config.title}
							</DialogTitle>
							<span
								className={cn(
									"rounded-md border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide",
									config.badgeClassName
								)}
							>
								{config.badge}
							</span>
						</div>
						<DialogDescription className="text-muted-foreground text-sm leading-relaxed">
							{config.description}
						</DialogDescription>
					</div>
				</div>

				<div
					className={cn(
						"text-muted-foreground rounded-lg border px-3 py-2 text-xs leading-relaxed",
						config.calloutClassName
					)}
				>
					Local bootstrap credentials:{" "}
					<code className="bg-background/80 text-foreground rounded px-1 py-0.5 font-mono text-[11px]">
						{config.seedUser}
					</code>{" "}
					with your seeded password.
				</div>
			</DialogHeader>

			<div className="px-5 py-4">{children}</div>
		</DialogContent>
	)
}
