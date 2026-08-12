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

function namePartsFromProfile(profile: UserProfile) {
	const parts = profile.name.trim().split(/\s+/).filter(Boolean)
	return {
		firstName: profile.firstName?.trim() || parts[0] || "",
		middleName:
			profile.middleName?.trim() || (parts.length > 2 ? parts.slice(1, -1).join(" ") : ""),
		lastName: profile.lastName?.trim() || (parts.length > 1 ? (parts[parts.length - 1] ?? "") : ""),
	}
}

export function EnpProfessionalProfileStep({ profile }: { profile: UserProfile }) {
	const update = useUpdateAuthProfileMutation()
	const initialNames = namePartsFromProfile(profile)
	const [namePrefix, setNamePrefix] = React.useState(profile.namePrefix ?? "")
	const [firstName, setFirstName] = React.useState(initialNames.firstName)
	const [middleName, setMiddleName] = React.useState(initialNames.middleName)
	const [lastName, setLastName] = React.useState(initialNames.lastName)
	const [phone, setPhone] = React.useState(profile.phone ?? "")
	const [localErr, setLocalErr] = React.useState<string | null>(null)

	React.useEffect(() => {
		const next = namePartsFromProfile(profile)
		setNamePrefix(profile.namePrefix ?? "")
		setFirstName(next.firstName)
		setMiddleName(next.middleName)
		setLastName(next.lastName)
		setPhone(profile.phone ?? "")
	}, [profile])

	const save = () => {
		setLocalErr(null)
		const trimmedFirst = firstName.trim()
		const trimmedMiddle = middleName.trim()
		const trimmedLast = lastName.trim()
		const trimmedPhone = phone.trim()

		if (!trimmedFirst || !trimmedLast) {
			setLocalErr("First name and last name are required.")
			return
		}
		if (!trimmedPhone) {
			setLocalErr("Phone number is required.")
			return
		}

		const name = [trimmedFirst, trimmedMiddle, trimmedLast].filter(Boolean).join(" ")

		void update
			.mutateAsync({
				name,
				firstName: trimmedFirst,
				middleName: trimmedMiddle,
				lastName: trimmedLast,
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
				<div className="grid gap-4 sm:grid-cols-3">
					<div className="space-y-2">
						<Label htmlFor="first-name">First name</Label>
						<Input
							id="first-name"
							placeholder="e.g. Juan"
							value={firstName}
							onChange={e => setFirstName(e.target.value)}
							autoComplete="given-name"
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="middle-name">Middle name</Label>
						<Input
							id="middle-name"
							placeholder="e.g. Miguel"
							value={middleName}
							onChange={e => setMiddleName(e.target.value)}
							autoComplete="additional-name"
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="last-name">Last name</Label>
						<Input
							id="last-name"
							placeholder="e.g. Reyes"
							value={lastName}
							onChange={e => setLastName(e.target.value)}
							autoComplete="family-name"
						/>
					</div>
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
