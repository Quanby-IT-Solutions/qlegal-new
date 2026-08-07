"use client"

import Link from "next/link"
import { ArrowRight01FreeIcons, Shield01FreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { profilePath } from "@/features/profile/lib/profile-routes"

function bannerCopy(status: UserProfile["identityStatus"]): {
	badge: string
	title: string
	description: string
	cta: string
	tone: "warning" | "pending" | "destructive"
} | null {
	switch (status) {
		case "unverified":
			return {
				badge: "Action required",
				title: "Verify your identity to unlock notarization",
				description:
					"Booking appointments, uploading documents, and joining signing sessions stay locked until you complete a one-time identity verification.",
				cta: "Verify my identity",
				tone: "warning",
			}
		case "pending":
			return {
				badge: "Under review",
				title: "Your identity verification is being reviewed",
				description:
					"We are checking your submission. Booking and document actions unlock automatically after approval.",
				cta: "View verification status",
				tone: "pending",
			}
		case "rejected":
			return {
				badge: "Verification declined",
				title: "Your identity verification was declined",
				description:
					"Your last attempt could not be verified. Retry with a clear photo of your government ID to restore access to notarization features.",
				cta: "Retry verification",
				tone: "destructive",
			}
		case "expired":
			return {
				badge: "Verification expired",
				title: "Your identity verification has expired",
				description:
					"Complete verification again to keep booking appointments and signing documents on the platform.",
				cta: "Re-verify now",
				tone: "destructive",
			}
		default:
			return null
	}
}

export function IdentityVerificationBanner({ profile }: { profile: UserProfile }) {
	const copy = bannerCopy(profile.identityStatus)
	if (!copy) return null

	const kycHref = profilePath(profile.role, { focus: "kyc" })

	return (
		<section
			aria-label="Identity verification required"
			className={cn(
				"relative overflow-hidden rounded-xl border p-5 shadow-sm sm:p-6",
				copy.tone === "warning" &&
					"border-primary/30 from-primary/10 via-background to-background bg-linear-to-r",
				copy.tone === "pending" &&
					"border-amber-500/30 bg-linear-to-r from-amber-500/10 via-transparent to-transparent",
				copy.tone === "destructive" &&
					"border-destructive/30 from-destructive/10 bg-linear-to-r via-transparent to-transparent"
			)}
		>
			<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
				<div
					className={cn(
						"flex size-12 shrink-0 items-center justify-center rounded-xl",
						copy.tone === "warning" && "bg-primary/15 text-primary",
						copy.tone === "pending" && "bg-amber-500/15 text-amber-600 dark:text-amber-400",
						copy.tone === "destructive" && "bg-destructive/15 text-destructive"
					)}
				>
					<HugeiconsIcon icon={Shield01FreeIcons} className="size-6" strokeWidth={2} aria-hidden />
				</div>
				<div className="min-w-0 flex-1 space-y-1.5">
					<Badge variant={copy.tone === "destructive" ? "destructive" : "secondary"}>
						{copy.badge}
					</Badge>
					<h2 className="text-base leading-snug font-semibold sm:text-lg">{copy.title}</h2>
					<p className="text-muted-foreground text-sm leading-relaxed">{copy.description}</p>
				</div>
				<Link
					href={kycHref}
					className={cn(
						buttonVariants({ size: "lg" }),
						"h-11 w-full shrink-0 gap-2 sm:w-auto",
						copy.tone === "destructive" && "bg-destructive hover:bg-destructive/90 text-white"
					)}
				>
					{copy.cta}
					<HugeiconsIcon
						icon={ArrowRight01FreeIcons}
						className="size-4"
						strokeWidth={2}
						aria-hidden
					/>
				</Link>
			</div>
		</section>
	)
}
