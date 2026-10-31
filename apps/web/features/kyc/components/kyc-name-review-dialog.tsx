"use client"

import * as React from "react"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useUpdateAuthProfileMutation } from "@/features/onboarding/api/profile-onboarding.hooks"

const CAPTURE_WAIT_MS = 90_000
const CAPTURE_POLL_MS = 2_000

type NameDraft = {
	firstName: string
	middleName: string
	lastName: string
}

function draftFromProfile(profile: UserProfile): NameDraft {
	return {
		firstName: profile.firstName ?? "",
		middleName: profile.middleName ?? "",
		lastName: profile.lastName ?? "",
	}
}

function sameName(draft: NameDraft, profile: UserProfile): boolean {
	const current = draftFromProfile(profile)
	return (
		draft.firstName.trim() === current.firstName.trim() &&
		draft.middleName.trim() === current.middleName.trim() &&
		draft.lastName.trim() === current.lastName.trim()
	)
}

/**
 * After the first successful KYC, ask the user to confirm the name read from their ID.
 * Confirming or correcting it saves the same first, middle, and last name used on the profile.
 */
export function KycNameReviewDialog() {
	const profileQ = useAuthProfileMeQuery()
	const updateProfile = useUpdateAuthProfileMutation()
	const profile = profileQ.data
	const [timedOut, setTimedOut] = React.useState(false)
	const [saved, setSaved] = React.useState(false)
	const required = profile?.kycNameReviewRequired === true && !saved
	const settled = profile?.kycNameCaptureSettled !== false
	const [draft, setDraft] = React.useState<NameDraft>({
		firstName: "",
		middleName: "",
		lastName: "",
	})
	const [error, setError] = React.useState<string | null>(null)
	const dirtyRef = React.useRef(false)
	const waiting = required && !settled && !timedOut
	const captureKey = profile
		? `${profile.kycNameCaptureSettled ?? ""}:${profile.firstName ?? ""}:${profile.middleName ?? ""}:${profile.lastName ?? ""}`
		: ""
	const [appliedKey, setAppliedKey] = React.useState("")

	// eslint-disable-next-line react-hooks/refs
	if (required && !waiting && profile && !dirtyRef.current && appliedKey !== captureKey) {
		setDraft(draftFromProfile(profile))
		setAppliedKey(captureKey)
	}

	React.useEffect(() => {
		if (!required || settled) return
		const started = Date.now()
		const id = window.setInterval(() => {
			if (Date.now() - started >= CAPTURE_WAIT_MS) {
				setTimedOut(true)
				window.clearInterval(id)
				return
			}
			void profileQ.refetch()
		}, CAPTURE_POLL_MS)
		return () => window.clearInterval(id)
	}, [required, settled, profileQ.refetch])

	function updateDraft(patch: Partial<NameDraft>) {
		dirtyRef.current = true
		setError(null)
		setDraft(current => ({ ...current, ...patch }))
	}

	async function save() {
		if (!profile) return
		const firstName = draft.firstName.trim()
		const middleName = draft.middleName.trim()
		const lastName = draft.lastName.trim()
		if (!firstName || !lastName) {
			setError("First name and last name are required.")
			return
		}
		try {
			await updateProfile.mutateAsync({
				firstName,
				middleName,
				lastName,
				suffix: profile.nameSuffix ?? "",
			})
			dirtyRef.current = false
			setSaved(true)
			toast.success("Name saved")
		} catch (saveError) {
			toast.error(saveError instanceof Error ? saveError.message : "Could not save your name")
		}
	}

	const unchanged = profile ? sameName(draft, profile) : true

	return (
		<Dialog open={required} disablePointerDismissal onOpenChange={() => {}}>
			<DialogContent
				showCloseButton={false}
				className="z-[60] sm:max-w-lg"
				aria-busy={waiting || undefined}
			>
				<DialogHeader>
					<DialogTitle>Confirm your name</DialogTitle>
					<DialogDescription>
						Your identity check read this name from your government ID. It is saved on your
						account and used on documents you notarize, so it has to match your ID.
					</DialogDescription>
				</DialogHeader>
				{waiting ? (
					<p className="text-muted-foreground text-sm" role="status">
						Reading the name from your ID…
					</p>
				) : (
					<div className="space-y-3">
						<div className="space-y-1.5">
							<Label htmlFor="kyc-name-first">First name</Label>
							<Input
								id="kyc-name-first"
								value={draft.firstName}
								autoComplete="given-name"
								onChange={event => updateDraft({ firstName: event.target.value })}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="kyc-name-middle">Middle name</Label>
							<Input
								id="kyc-name-middle"
								value={draft.middleName}
								autoComplete="additional-name"
								onChange={event => updateDraft({ middleName: event.target.value })}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="kyc-name-last">Last name</Label>
							<Input
								id="kyc-name-last"
								value={draft.lastName}
								autoComplete="family-name"
								onChange={event => updateDraft({ lastName: event.target.value })}
							/>
						</div>
						{error ? <p className="text-destructive text-xs">{error}</p> : null}
					</div>
				)}
				{waiting ? null : (
					<DialogFooter>
						<Button type="button" disabled={updateProfile.isPending} onClick={() => void save()}>
							{updateProfile.isPending
								? "Saving…"
								: unchanged
									? "This name is correct"
									: "Save name"}
						</Button>
					</DialogFooter>
				)}
			</DialogContent>
		</Dialog>
	)
}
