"use client"

import * as React from "react"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { useUpdateAuthProfileMutation } from "@/features/onboarding/api/profile-onboarding.hooks"
import { CancelEnpOnboardingButton } from "@/features/onboarding/components/cancel-enp-onboarding-button"

export function EnpProfessionalProfileStep({ profile }: { profile: UserProfile }) {
	const update = useUpdateAuthProfileMutation()
	const [namePrefix, setNamePrefix] = React.useState(profile.namePrefix ?? "")
	const [phone, setPhone] = React.useState(profile.phone ?? "")
	const [displayName, setDisplayName] = React.useState(profile.name ?? "")
	const [localErr, setLocalErr] = React.useState<string | null>(null)

	React.useEffect(() => {
		setNamePrefix(profile.namePrefix ?? "")
		setPhone(profile.phone ?? "")
		setDisplayName(profile.name ?? "")
	}, [profile])

	const save = () => {
		setLocalErr(null)
		const trimmedPhone = phone.trim()
		if (!displayName.trim()) {
			setLocalErr("Add your full name as it should appear on records.")
			return
		}
		if (!trimmedPhone) {
			setLocalErr("Phone number is required.")
			return
		}

		void update
			.mutateAsync({
				name: displayName.trim(),
				namePrefix: namePrefix.trim() || undefined,
				phone: trimmedPhone,
			})
			.then(() => toast.success("Practice profile saved"))
			.catch(() => toast.error("Could not save your profile"))
	}

	return (
		<Card className="border-border/80 w-full shadow-md">
			<CardHeader className="space-y-1">
				<CardTitle className="text-xl">Practice profile</CardTitle>
				<CardDescription>
					Add your name, optional prefix, and phone number before the certification course. Complete
					identity verification anytime from Profile.
				</CardDescription>
			</CardHeader>
			<CardContent className="grid gap-5">
				<div className="space-y-2">
					<Label htmlFor="name-prefix">Prefix (optional)</Label>
					<Input
						id="name-prefix"
						placeholder="e.g. Atty., Atty. / ENP"
						value={namePrefix}
						onChange={e => setNamePrefix(e.target.value)}
						autoComplete="honorific-prefix"
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="full-name">Full name</Label>
					<Input
						id="full-name"
						placeholder="e.g. Juan Miguel Reyes"
						value={displayName}
						onChange={e => setDisplayName(e.target.value)}
						autoComplete="name"
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="phone">Phone</Label>
					<Input
						id="phone"
						type="tel"
						placeholder="+63 917 123 4567"
						value={phone}
						onChange={e => setPhone(e.target.value)}
						autoComplete="tel"
					/>
				</div>
				{localErr ? <p className="text-destructive text-sm">{localErr}</p> : null}
				<div className="flex items-center justify-between gap-3">
					<CancelEnpOnboardingButton variant="outline" size="lg" className="min-h-11" />
					<Button
						type="button"
						size="lg"
						className="min-h-11"
						disabled={update.isPending}
						onClick={save}
					>
						{update.isPending ? "Saving…" : "Save and continue"}
					</Button>
				</div>
			</CardContent>
		</Card>
	)
}
