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
import { missingNotarialCredentialFields } from "@/features/profile/lib/notarial-credentials-complete"
import { profilePath } from "@/features/profile/lib/profile-routes"

interface NotarialCredentialsRequiredDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	profile: UserProfile
}

/** Shown only when the ENP tries Send Quote with incomplete notarial credentials. */
export function NotarialCredentialsRequiredDialog({
	open,
	onOpenChange,
	profile,
}: NotarialCredentialsRequiredDialogProps) {
	const missing = missingNotarialCredentialFields(profile)

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="ring-amber-500/30 gap-0 p-0 ring-2 sm:max-w-md">
				<div className="space-y-3 border-b border-amber-500/25 bg-amber-500/10 px-5 py-5">
					<DialogHeader className="space-y-2 text-start">
						<p className="text-[0.65rem] font-semibold tracking-wider text-amber-700 uppercase dark:text-amber-400">
							Setup required
						</p>
						<DialogTitle className="text-base">Complete MCLE / ULAS credentials</DialogTitle>
						<DialogDescription className="text-foreground/85 text-sm leading-relaxed">
							You cannot send a quote until your notarial credentials are complete. These print on
							your electronic seal and notarial certificate.
						</DialogDescription>
					</DialogHeader>
					{missing.length > 0 ? (
						<div className="rounded-lg border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-sm">
							<p className="mb-2 font-medium">Still needed:</p>
							<ul className="text-muted-foreground grid gap-1 leading-relaxed sm:grid-cols-2">
								{missing.map(field => (
									<li key={field.label} className="flex items-center gap-2">
										<span
											className="inline-flex size-1.5 shrink-0 rounded-full bg-amber-500"
											aria-hidden
										/>
										{field.label}
									</li>
								))}
							</ul>
						</div>
					) : null}
				</div>
				<div className="px-5 py-4">
					<Link
						href={profilePath(profile.role, { focus: "notarial" }) as Route}
						onClick={() => onOpenChange(false)}
						className={cn(buttonVariants({ variant: "default" }), "h-9 w-full sm:w-auto")}
					>
						Complete notarial credentials
					</Link>
				</div>
			</DialogContent>
		</Dialog>
	)
}
