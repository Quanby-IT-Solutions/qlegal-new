"use client"

import type { Route } from "next"
import Link from "next/link"

import type { UserProfile } from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"
import { useHyperVergeSdk } from "@/features/kyc/hooks/use-hyperverge-sdk"
import { profilePath } from "@/features/profile/lib/profile-routes"

import { profileKycGateMessage } from "../lib/profile-kyc-gate"

interface ProfileKycRequiredDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	profile: UserProfile
	context: "booking" | "lobby" | "respond" | "applyEnp"
}

/** Shown only when the user tries a gated action — never auto-opened on load/refresh. */
export function ProfileKycRequiredDialog({
	open,
	onOpenChange,
	profile,
	context,
}: ProfileKycRequiredDialogProps) {
	const isApplyEnp = context === "applyEnp"
	const hv = useHyperVergeSdk({ initialProfile: profile, skipExpiryGate: true })

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Identity verification required</DialogTitle>
					<DialogDescription>{profileKycGateMessage(profile.role, context)}</DialogDescription>
				</DialogHeader>
				{isApplyEnp ? (
					<div className="space-y-2">
						<Button
							type="button"
							className="w-full"
							disabled={hv.isLoading}
							onClick={() => {
								void hv.launch()
							}}
						>
							{hv.isLoading ? "Opening verification..." : "Verify identity"}
						</Button>
						{hv.error ? <p className="text-destructive text-xs break-words">{hv.error}</p> : null}
					</div>
				) : (
					<Link
						href={profilePath(profile.role, { focus: "kyc", hashKyc: true }) as Route}
						onClick={() => onOpenChange(false)}
						className={cn(buttonVariants({ variant: "default" }), "self-start")}
					>
						Go to Profile verification
					</Link>
				)}
			</DialogContent>
		</Dialog>
	)
}
