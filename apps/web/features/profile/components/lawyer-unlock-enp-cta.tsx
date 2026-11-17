"use client"

import { ArrowRight01FreeIcons, JusticeScaleFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { isConsultationOnlyAccount } from "@/features/profile/lib/account-role-badge"
import { missingNotarialCredentialFields } from "@/features/profile/lib/notarial-credentials-complete"

/** Soft path from Lawyer → full ENP once Roll / NPN / commission are in place. */
export function LawyerUnlockEnpCta({
	profile,
	onStartEditing,
	className,
}: {
	profile: UserProfile
	onStartEditing: () => void
	className?: string
}) {
	if (!isConsultationOnlyAccount(profile)) return null

	const missing = missingNotarialCredentialFields(profile)
	const blocked = Boolean(profile.commissionValidation?.blocked)
	const topMissing = missing.slice(0, 4)

	return (
		<Card
			className={cn(
				"border-primary/20 bg-primary/[0.03] flex h-full flex-col shadow-sm",
				className
			)}
		>
			<CardHeader className="flex flex-row items-start gap-3 space-y-0 pb-3">
				<span className="bg-primary/10 text-primary inline-flex size-9 shrink-0 items-center justify-center rounded-lg">
					<HugeiconsIcon icon={JusticeScaleFreeIcons} className="size-5" strokeWidth={1.75} />
				</span>
				<div className="min-w-0 flex-1">
					<CardTitle className="text-base">Path to ENP notarization</CardTitle>
					<CardDescription className="text-muted-foreground mt-1 leading-relaxed">
						{blocked
							? "Your commission needs attention with the Supreme Court registry before notarization unlocks. You can still offer consultations."
							: "You can take consultations now. Add Roll Number, NPN, and a valid commission to unlock full ENP notarization."}
					</CardDescription>
				</div>
			</CardHeader>
			<CardContent className="flex flex-1 flex-col justify-between gap-4">
				{topMissing.length > 0 ? (
					<div>
						<p className="mb-2 text-sm font-medium">Still needed</p>
						<ul className="text-muted-foreground grid gap-1.5 text-sm leading-relaxed sm:grid-cols-2">
							{topMissing.map(field => (
								<li key={field.label} className="flex items-center gap-2">
									<span
										className="bg-primary/50 inline-flex size-1.5 shrink-0 rounded-full"
										aria-hidden
									/>
									{field.label}
								</li>
							))}
							{missing.length > topMissing.length ? (
								<li className="text-muted-foreground/80 text-xs sm:col-span-2">
									+{missing.length - topMissing.length} more in credentials
								</li>
							) : null}
						</ul>
					</div>
				) : (
					<p className="text-muted-foreground text-sm leading-relaxed">
						Review your notarial credentials below to keep commission details current.
					</p>
				)}
				<Button type="button" variant="outline" className="self-start" onClick={onStartEditing}>
					Update credentials
					<HugeiconsIcon icon={ArrowRight01FreeIcons} className="ml-1.5 size-4" strokeWidth={2} />
				</Button>
			</CardContent>
		</Card>
	)
}
