"use client"

import * as React from "react"
import Link from "next/link"
import { CheckmarkCircle02Icon, Shield01FreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { SessionBootstrap, UserProfile } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { isIdentityBlockedAsDuplicate } from "@/features/kyc/lib/identity-renewal-pending"
import { identityReverificationBadgeLabel } from "@/features/kyc/lib/identity-reverification-copy"
import {
	IDENTITY_BANNER_COOKIE,
	persistIdentityBannerHidden,
} from "@/features/navigation/lib/identity-banner-preference"
import { profilePath } from "@/features/profile/lib/profile-routes"

function identityHeadline(
	status: UserProfile["identityStatus"],
	blocked: boolean,
	certified: boolean
): string {
	if (blocked) return "Identity already registered"
	if (certified) return "You are ENP Certified"
	switch (status) {
		case "verified":
			return "Your Identity is Verified"
		case "pending":
			return "Your identity is under review"
		case "rejected":
			return "Identity verification needs another try"
		case "expired":
			return "Your identity verification expired"
		default:
			return "Verify your identity"
	}
}

export function IdentityStatusBanner({
	profile,
	audience,
	initiallyHidden,
	fullBleed = false,
}: {
	profile: UserProfile | SessionBootstrap
	audience: "client" | "enp"
	initiallyHidden: boolean
	fullBleed?: boolean
}) {
	const meQ = useAuthProfileMeQuery()
	const detailed = meQ.data
	const [hidden, setHidden] = React.useState(initiallyHidden)

	React.useEffect(() => {
		try {
			const stored = localStorage.getItem(IDENTITY_BANNER_COOKIE)
			if (stored === "hidden" || stored === "shown") setHidden(stored === "hidden")
		} catch {
			// Keep the server value when storage is unavailable.
		}
	}, [])

	const identityStatus = detailed?.identityStatus ?? profile.identityStatus
	const blocked = detailed ? isIdentityBlockedAsDuplicate(detailed) : false
	const certified = audience === "enp" && detailed?.certificateStatus === "active"
	const needsAction = blocked || identityStatus !== "verified"
	const reverificationLabel =
		identityStatus === "verified" && detailed ? identityReverificationBadgeLabel(detailed) : null
	const profileHref = profilePath(profile.role)
	const actionHref = needsAction ? profilePath(profile.role, { focus: "kyc" }) : profileHref
	const commissionNumber = detailed?.commissionNumber?.trim()
	const showVerifiedMark =
		!blocked && identityStatus === "verified" && (audience === "client" || certified)

	function setBannerHidden(next: boolean) {
		setHidden(next)
		persistIdentityBannerHidden(next)
	}

	const description = blocked
		? audience === "enp"
			? "This identity is already registered to another account. Notarization stays locked until support reviews it."
			: "This identity is already registered to another account. Booking stays locked until support reviews it."
		: certified
			? `You can notarize documents and manage your notarial book on ${brand.shortName}.${commissionNumber ? ` Commission ${commissionNumber}.` : ""}`
			: identityStatus === "verified"
				? audience === "enp"
					? `Finish certification to notarize documents and open your notarial book on ${brand.shortName}.`
					: `You can now book accredited Electronic Notaries Public (ENPs) and access all services on ${brand.shortName}.`
				: audience === "enp"
					? "Complete liveness check and upload a valid government ID before you notarize."
					: "Complete liveness check and upload a valid government ID to book sessions and message your notary."

	return (
		<div className={cn("mb-4", fullBleed && "shrink-0 px-4 pt-4 sm:px-5 lg:px-6")}>
			{hidden ? (
				<div className="flex justify-end">
					<Button type="button" variant="outline" size="sm" onClick={() => setBannerHidden(false)}>
						Show banner
					</Button>
				</div>
			) : (
				<section className="flex min-w-0 flex-col gap-4 rounded-2xl border border-sky-100 bg-sky-50 p-4 text-sky-950 sm:flex-row sm:items-center sm:p-5 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-50">
					<div className="relative flex size-16 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-600 dark:bg-sky-900/70 dark:text-sky-100">
						<HugeiconsIcon icon={Shield01FreeIcons} className="size-8" strokeWidth={2} aria-hidden />
						{showVerifiedMark ? (
							<span className="absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full bg-emerald-500 text-white">
								<HugeiconsIcon
									icon={CheckmarkCircle02Icon}
									className="size-4"
									strokeWidth={2}
									aria-hidden
								/>
							</span>
						) : null}
					</div>
					<div className="min-w-0 flex-1">
						<div className="flex flex-wrap items-center gap-2">
							<h2 className="text-base font-semibold break-words">
								{identityHeadline(identityStatus, blocked, certified)}
							</h2>
							{reverificationLabel ? <Badge variant="outline">{reverificationLabel}</Badge> : null}
						</div>
						<p className="mt-1 text-sm leading-relaxed break-words opacity-80">{description}</p>
					</div>
					<div className="flex shrink-0 flex-wrap items-center gap-2">
						<Link
							href={actionHref}
							className={cn(
								buttonVariants({ variant: "outline", size: "sm" }),
								"bg-card shrink-0 rounded-full"
							)}
						>
							{needsAction ? "Continue verification" : "View Profile"}
						</Link>
						<Button type="button" variant="ghost" size="sm" onClick={() => setBannerHidden(true)}>
							Hide
						</Button>
					</div>
				</section>
			)}
		</div>
	)
}
