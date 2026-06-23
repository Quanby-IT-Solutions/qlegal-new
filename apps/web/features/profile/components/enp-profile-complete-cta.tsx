"use client"

import {
	AlertCircleFreeIcons,
	ArrowRight01FreeIcons,
} from "@hugeicons/core-free-icons"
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
import {
	isNotarialCredentialsComplete,
	missingNotarialCredentialFields,
} from "@/features/profile/lib/notarial-credentials-complete"

export function EnpProfileCompleteCta({
	profile,
	onStartEditing,
}: {
	profile: UserProfile
	onStartEditing: () => void
}) {
	if (profile.role !== "enp" || isNotarialCredentialsComplete(profile)) return null

	const missing = missingNotarialCredentialFields(profile)

	return (
		<Card className="border-amber-500/25 bg-amber-500/[0.04] shadow-sm">
			<CardHeader className="flex flex-row items-start gap-3 space-y-0">
				<span className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-amber-500/10 text-amber-500">
					<HugeiconsIcon icon={AlertCircleFreeIcons} className="size-5" strokeWidth={2} />
				</span>
				<div className="min-w-0 flex-1">
					<CardTitle className="text-base">Complete your ENP details</CardTitle>
					<CardDescription className="text-muted-foreground mt-1 leading-relaxed">
						Add your notarial credentials so they appear on your electronic seal, notarial book
						entries, and Supreme Court registry sync.
					</CardDescription>
				</div>
			</CardHeader>
			<CardContent className="space-y-4 pl-[60px]">
				<div>
					<p className="mb-2 text-sm font-medium">Still needed:</p>
					<ul className="text-muted-foreground grid gap-1 text-sm leading-relaxed sm:grid-cols-2">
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
				<Button type="button" onClick={onStartEditing}>
					Complete notarial credentials
					<HugeiconsIcon icon={ArrowRight01FreeIcons} className="ml-1.5 size-4" strokeWidth={2} />
				</Button>
			</CardContent>
		</Card>
	)
}
