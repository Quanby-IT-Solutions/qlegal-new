"use client"

import type { Route } from "next"
import Link from "next/link"

import type { UserProfile } from "@repo/contracts"

import { buttonVariants } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"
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
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Identity verification required</DialogTitle>
					<DialogDescription>{profileKycGateMessage(profile.role, context)}</DialogDescription>
				</DialogHeader>
				<Link
					href={profilePath(profile.role, { focus: "kyc", hashKyc: true }) as Route}
					onClick={() => onOpenChange(false)}
					className={cn(buttonVariants({ variant: "default" }), "self-start")}
				>
					Go to Profile verification
				</Link>
			</DialogContent>
		</Dialog>
	)
}
