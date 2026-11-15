"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { normalizePhilippineMobile, sanitizePhoneInput } from "@/core/lib/phone-input"
import { useUpdateAuthProfileMutation } from "@/features/onboarding/api/profile-onboarding.hooks"

const PHONE_REQUIRED_MESSAGE = "Contact number is required"
const PHONE_INVALID_MESSAGE =
	"Enter a valid Philippine mobile number (e.g. 09XXXXXXXXX or +639XXXXXXXXX)"

export function hasProfileMobile(phone: string | null | undefined): boolean {
	return normalizePhilippineMobile(phone ?? "") !== null
}

function mutationErrorMessage(error: unknown): string {
	if (!error || typeof error !== "object") return "Could not save your mobile number. Try again."
	const maybeMessage = (error as { message?: unknown }).message
	if (typeof maybeMessage === "string" && maybeMessage.trim()) return maybeMessage
	return "Could not save your mobile number. Try again."
}

export function ClientUploadPhoneFields({ onSaved }: { onSaved: () => void }) {
	const updateProfile = useUpdateAuthProfileMutation()
	const [value, setValue] = React.useState("")
	const [error, setError] = React.useState<string | null>(null)

	async function save() {
		const trimmed = value.trim()
		if (!trimmed) {
			setError(PHONE_REQUIRED_MESSAGE)
			return
		}
		const normalized = normalizePhilippineMobile(trimmed)
		if (!normalized) {
			setError(PHONE_INVALID_MESSAGE)
			return
		}
		try {
			await updateProfile.mutateAsync({ phone: normalized })
			onSaved()
		} catch (saveError) {
			toast.error(mutationErrorMessage(saveError))
		}
	}

	return (
		<div className="space-y-3 rounded-lg border border-dashed p-4" data-guide-field="phone">
			<div className="space-y-1.5">
				<Label htmlFor="upload-mobile">Mobile number</Label>
				<p className="text-muted-foreground text-xs leading-relaxed">
					Add your mobile number before uploading a document. It is saved to your profile.
				</p>
				<Input
					id="upload-mobile"
					type="tel"
					inputMode="tel"
					autoComplete="tel"
					value={value}
					maxLength={32}
					placeholder="09XXXXXXXXX or +639XXXXXXXXX"
					aria-invalid={error ? true : undefined}
					aria-describedby={error ? "upload-mobile-error" : undefined}
					onChange={event => {
						setValue(sanitizePhoneInput(event.target.value))
						setError(null)
					}}
					onKeyDown={event => {
						if (event.key === "Enter") {
							event.preventDefault()
							void save()
						}
					}}
				/>
				{error ? (
					<p id="upload-mobile-error" className="text-destructive text-xs">
						{error}
					</p>
				) : null}
			</div>
			<Button type="button" onClick={() => void save()} disabled={updateProfile.isPending}>
				{updateProfile.isPending ? "Saving…" : "Save mobile number"}
			</Button>
		</div>
	)
}

/** Shows a required mobile field above the file step until the profile has one. */
export function ClientUploadPhoneGate({
	phone,
	onSaved,
	children,
}: {
	phone: string | null | undefined
	onSaved?: () => void
	children: React.ReactNode
}) {
	const [saved, setSaved] = React.useState(false)
	if (saved || hasProfileMobile(phone)) return <>{children}</>
	return (
		<div className="space-y-4">
			<ClientUploadPhoneFields
				onSaved={() => {
					setSaved(true)
					onSaved?.()
				}}
			/>
			{children}
		</div>
	)
}

export function ClientUploadPhoneDialog({
	open,
	onOpenChange,
	onSaved,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	onSaved: () => void
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Mobile number required</DialogTitle>
					<DialogDescription>
						Add your mobile number to finish uploading this document. It is saved to your profile.
					</DialogDescription>
				</DialogHeader>
				<ClientUploadPhoneFields onSaved={onSaved} />
			</DialogContent>
		</Dialog>
	)
}
