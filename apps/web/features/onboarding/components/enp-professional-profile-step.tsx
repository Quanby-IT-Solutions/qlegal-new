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
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/core/components/ui/input-group"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { normalizePhilippineMobile } from "@/core/lib/phone-input"
import { useUpdateAuthProfileMutation } from "@/features/onboarding/api/profile-onboarding.hooks"
import { CancelEnpOnboardingButton } from "@/features/onboarding/components/cancel-enp-onboarding-button"

const LOCAL_MOBILE_DIGIT_COUNT = 9
const LOCAL_MOBILE_DIGITS_PATTERN = /^\d{9}$/

function namePartsFromProfile(profile: UserProfile) {
	const parts = profile.name.trim().split(/\s+/).filter(Boolean)
	return {
		firstName: profile.firstName?.trim() || parts[0] || "",
		middleName:
			profile.middleName?.trim() || (parts.length > 2 ? parts.slice(1, -1).join(" ") : ""),
		lastName: profile.lastName?.trim() || (parts.length > 1 ? (parts[parts.length - 1] ?? "") : ""),
	}
}

function localMobileDigitsFromPhone(value: string | null): string {
	const digits = value?.replace(/\D/g, "") ?? ""
	if (digits.startsWith("639") && digits.length >= 12) return digits.slice(3, 12)
	if (digits.startsWith("09") && digits.length >= 11) return digits.slice(2, 11)
	if (digits.startsWith("9") && digits.length >= 10) return digits.slice(1, 10)
	if (digits.length === LOCAL_MOBILE_DIGIT_COUNT) return digits
	return ""
}

function sanitizeLocalMobileDigits(value: string): string {
	return value.replace(/\D/g, "").slice(0, LOCAL_MOBILE_DIGIT_COUNT)
}

export function EnpProfessionalProfileStep({ profile }: { profile: UserProfile }) {
	const update = useUpdateAuthProfileMutation()
	const initialNames = namePartsFromProfile(profile)
	const [namePrefix, setNamePrefix] = React.useState(profile.namePrefix ?? "")
	const [firstName, setFirstName] = React.useState(initialNames.firstName)
	const [middleName, setMiddleName] = React.useState(initialNames.middleName)
	const [lastName, setLastName] = React.useState(initialNames.lastName)
	const [phone, setPhone] = React.useState(localMobileDigitsFromPhone(profile.phone))
	const [localErr, setLocalErr] = React.useState<string | null>(null)
	const legalNameLocked = profile.identityStatus === "verified"

	React.useEffect(() => {
		const next = namePartsFromProfile(profile)
		setNamePrefix(profile.namePrefix ?? "")
		setFirstName(next.firstName)
		setMiddleName(next.middleName)
		setLastName(next.lastName)
		setPhone(localMobileDigitsFromPhone(profile.phone))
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
		if (!LOCAL_MOBILE_DIGITS_PATTERN.test(trimmedPhone)) {
			setLocalErr("Enter the 9 digits after +639 (e.g. 171234567).")
			return
		}
		const normalizedPhone = normalizePhilippineMobile(`+639${trimmedPhone}`)
		if (!normalizedPhone) {
			setLocalErr("Enter the 9 digits after +639 (e.g. 171234567).")
			return
		}

		const name = [trimmedFirst, trimmedMiddle, trimmedLast].filter(Boolean).join(" ")

		void update
			.mutateAsync({
				...(legalNameLocked
					? {}
					: {
							name,
							firstName: trimmedFirst,
							middleName: trimmedMiddle,
							lastName: trimmedLast,
						}),
				namePrefix: namePrefix.trim() || undefined,
				phone: normalizedPhone,
			})
			.then(() => toast.success("Practice profile saved"))
			.catch(error =>
				toast.error(getOrpcMutationErrorMessage(error, "Could not save your profile"))
			)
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
							disabled={legalNameLocked}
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
							disabled={legalNameLocked}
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
							disabled={legalNameLocked}
						/>
					</div>
				</div>
				{legalNameLocked ? (
					<p className="text-muted-foreground -mt-3 text-xs">
						Your legal name is locked after identity verification.
					</p>
				) : null}
				<div className="space-y-2">
					<Label htmlFor="phone">Phone</Label>
					<InputGroup className="bg-background h-8 overflow-hidden">
						<InputGroupAddon
							aria-hidden="true"
							className="bg-muted text-foreground h-full min-w-14 justify-center border-r px-3 py-0 font-semibold"
						>
							+639
						</InputGroupAddon>
						<InputGroupInput
							id="phone"
							type="tel"
							inputMode="numeric"
							pattern="\d{9}"
							maxLength={LOCAL_MOBILE_DIGIT_COUNT}
							placeholder="171234567"
							value={phone}
							onChange={e => setPhone(sanitizeLocalMobileDigits(e.target.value))}
							autoComplete="tel-national"
							className="h-full"
							aria-invalid={localErr?.startsWith("Enter the 9 digits") ? true : undefined}
						/>
					</InputGroup>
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
