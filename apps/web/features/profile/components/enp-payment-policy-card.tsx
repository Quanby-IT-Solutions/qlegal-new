"use client"

import * as React from "react"
import { toast } from "sonner"

import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { PLATFORM_FOUR_HOUR_POLICY_PLACEHOLDER } from "@/features/appointments/components/quote-client-notice"
import { useUpdateAuthProfileMutation } from "@/features/onboarding/api/profile-onboarding.hooks"

import { EditableCard } from "./editable-card"

const POLICY_MAX_LENGTH = 2000

export function EnpPaymentPolicyCard({ saved }: { saved: string }) {
	const updateProfile = useUpdateAuthProfileMutation()
	const [draft, setDraft] = React.useState(saved)

	React.useEffect(() => {
		setDraft(saved)
	}, [saved])

	async function save(): Promise<boolean> {
		try {
			await updateProfile.mutateAsync({ paymentCancellationPolicy: draft.trim() })
			toast.success("Payment policy saved")
			return true
		} catch {
			toast.error("Could not save payment policy")
			return false
		}
	}

	return (
		<EditableCard
			title="Payment & cancellation policy"
			onSave={save}
			onCancel={() => setDraft(saved)}
		>
			{editing =>
				editing ? (
					<div className="space-y-2">
						<Label htmlFor="enp-payment-policy">What clients read before they book</Label>
						<Textarea
							id="enp-payment-policy"
							name="paymentCancellationPolicy"
							rows={6}
							maxLength={POLICY_MAX_LENGTH}
							value={draft}
							onChange={event => setDraft(event.target.value)}
							className="min-h-40 resize-y"
							aria-describedby="enp-payment-policy-hint"
							placeholder={PLATFORM_FOUR_HOUR_POLICY_PLACEHOLDER}
						/>
						<p
							id="enp-payment-policy-hint"
							className="text-muted-foreground text-xs leading-relaxed"
						>
							This is a disclosure clients read before they book or accept a quote. It is not a
							pricing engine and does not change cancellation fees. Leave it blank to show the
							platform&apos;s four-hour default.
						</p>
					</div>
				) : draft.trim() ? (
					<p className="text-sm leading-relaxed whitespace-pre-wrap">{draft.trim()}</p>
				) : (
					<p className="text-muted-foreground text-sm whitespace-pre-wrap">
						{PLATFORM_FOUR_HOUR_POLICY_PLACEHOLDER}
					</p>
				)
			}
		</EditableCard>
	)
}
