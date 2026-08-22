"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { Alert02FreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
} from "@/core/components/ui/alert-dialog"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	identityExpiryRenewalDescription,
	identityExpiryRenewalTitle,
} from "@/features/kyc/lib/identity-reverification-copy"
import {
	identityRenewalProfileRoles,
	isIdentityRenewalPending,
} from "@/features/kyc/lib/identity-renewal-pending"
import { profilePath } from "@/features/profile/lib/profile-routes"

const DIALOG_DISMISS_PREFIX = "ql-identity-renewal-dialog-dismissed-until:"
const DIALOG_DISMISS_MS = 24 * 60 * 60 * 1000

function dialogDismissKey(userId: string) {
	return `${DIALOG_DISMISS_PREFIX}${userId}`
}

function readDialogDismissed(userId: string): boolean {
	if (typeof localStorage === "undefined") return false
	try {
		const raw = localStorage.getItem(dialogDismissKey(userId))
		if (!raw) return false
		const until = Number(raw)
		if (!Number.isFinite(until)) {
			localStorage.removeItem(dialogDismissKey(userId))
			return false
		}
		if (Date.now() >= until) {
			localStorage.removeItem(dialogDismissKey(userId))
			return false
		}
		return true
	} catch {
		return false
	}
}

function writeDialogDismissed(userId: string, dismissed: boolean) {
	if (typeof localStorage === "undefined") return
	try {
		const key = dialogDismissKey(userId)
		if (dismissed) {
			localStorage.setItem(key, String(Date.now() + DIALOG_DISMISS_MS))
		} else {
			localStorage.removeItem(key)
		}
	} catch {
		// localStorage may be blocked
	}
}

function isProfileKycFocusPath(pathname: string, focus: string | null): boolean {
	if (!pathname.endsWith("/profile")) return false
	return focus === "kyc"
}

export function IdentityVerificationRenewalNotice() {
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const [open, setOpen] = React.useState(false)

	const renewalPending = isIdentityRenewalPending(profile)
	const profileId = profile?.id
	const validityDays = profile?.identityVerificationValidityDays ?? 14
	const kycHref = profile ? profilePath(profile.role, { focus: "kyc" }) : "/profile?focus=kyc"
	const onKycPage = isProfileKycFocusPath(pathname, searchParams.get("focus"))

	const dismissDialog = React.useCallback(() => {
		setOpen(false)
		if (profileId) writeDialogDismissed(profileId, true)
	}, [profileId])

	const handleOpenChange = React.useCallback(
		(nextOpen: boolean) => {
			if (nextOpen) {
				setOpen(true)
				return
			}
			dismissDialog()
		},
		[dismissDialog]
	)

	React.useEffect(() => {
		if (!renewalPending || !profileId || onKycPage) {
			setOpen(false)
			return
		}
		if (!readDialogDismissed(profileId)) {
			setOpen(true)
		}
	}, [renewalPending, profileId, onKycPage])

	if (!profile || !identityRenewalProfileRoles(profile) || !renewalPending) {
		return null
	}

	return (
		<AlertDialog open={open} onOpenChange={handleOpenChange}>
			<AlertDialogContent
				aria-labelledby="identity-renewal-title"
				aria-describedby="identity-renewal-desc"
				className="ring-destructive/25 w-[calc(100vw-2rem)] !max-w-[34rem] gap-0 p-0 ring-2 sm:!max-w-[34rem]"
			>
				<div className="border-destructive/30 bg-destructive/10 space-y-4 border-b px-5 py-5">
					<div className="flex gap-3">
						<span
							className="bg-destructive/15 text-destructive ring-destructive/25 inline-flex size-10 shrink-0 items-center justify-center rounded-full ring-2"
							aria-hidden
						>
							<HugeiconsIcon icon={Alert02FreeIcons} className="size-5" strokeWidth={2} />
						</span>
						<div className="min-w-0 flex-1 space-y-1">
							<p className="text-destructive text-[0.65rem] font-semibold tracking-wider uppercase">
								Identity verification
							</p>
							<h2 id="identity-renewal-title" className="text-destructive text-base font-bold">
								{identityExpiryRenewalTitle(validityDays)}
							</h2>
							<p id="identity-renewal-desc" className="text-foreground/85 text-sm leading-relaxed">
								{identityExpiryRenewalDescription(validityDays)}
							</p>
						</div>
					</div>
					<div className="border-destructive/30 bg-destructive/5 rounded-lg border px-4 py-3 text-sm">
						<p className="text-destructive font-semibold">Complete HyperVerge KYC again</p>
						<p className="text-destructive/90 mt-1 leading-relaxed">
							Bookings, meetings, and other identity-gated actions stay unavailable until your fresh
							verification succeeds.
						</p>
					</div>
				</div>

				<div className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center">
					<Link
						href={kycHref}
						className={cn(buttonVariants({ size: "default" }), "h-9 w-full sm:w-auto")}
						onClick={dismissDialog}
					>
						Start identity verification
					</Link>
					<AlertDialogCancel
						className="h-9 w-full sm:w-auto"
						variant="outline"
						onClick={event => {
							event.preventDefault()
							dismissDialog()
						}}
					>
						Remind me later
					</AlertDialogCancel>
				</div>
				<p className="text-muted-foreground px-5 pb-4 text-[0.65rem] leading-snug">
					Remind me later hides this notice for 24 hours. The header banner stays until you complete
					identity verification.
				</p>
			</AlertDialogContent>
		</AlertDialog>
	)
}
