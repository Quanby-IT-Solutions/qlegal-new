"use client"

import type { Route } from "next"
import Link from "next/link"

import type { UserProfile } from "@repo/contracts"

import { buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { profilePath } from "@/features/profile/lib/profile-routes"

import { profileKycGateMessage } from "../lib/profile-kyc-gate"

interface ProfileKycRequiredCardProps {
	profile: UserProfile
	context: "booking" | "lobby" | "respond" | "applyEnp"
	backHref?: Route
	backLabel?: string
	/** Same-app path to resume after verification (the profile page redirects back to it). */
	returnTo?: string
}

/** Appends returnTo to the profile link's query, keeping the #profile-kyc-verification hash. */
function kycHrefWithReturnTo(href: string, returnTo?: string): Route {
	const path = returnTo?.trim()
	if (!path || !path.startsWith("/") || path.startsWith("//")) return href as Route
	const [pathAndQuery, hash] = href.split("#")
	const separator = pathAndQuery!.includes("?") ? "&" : "?"
	const next = `${pathAndQuery}${separator}returnTo=${encodeURIComponent(path)}`
	return (hash ? `${next}#${hash}` : next) as Route
}

export function ProfileKycRequiredCard({
	profile,
	context,
	backHref,
	backLabel = "Back",
	returnTo,
}: ProfileKycRequiredCardProps) {
	return (
		<Card className="border-border/80">
			<CardHeader>
				<CardTitle className="text-base">Identity verification required</CardTitle>
				<CardDescription>{profileKycGateMessage(profile.role, context)}</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-wrap gap-3">
				<Link
					href={kycHrefWithReturnTo(profilePath(profile.role, { hashKyc: true }), returnTo)}
					className={cn(buttonVariants({ variant: "default" }))}
				>
					Go to Profile verification
				</Link>
				{backHref ? (
					<Link href={backHref} className={cn(buttonVariants({ variant: "outline" }))}>
						{backLabel}
					</Link>
				) : null}
			</CardContent>
		</Card>
	)
}
