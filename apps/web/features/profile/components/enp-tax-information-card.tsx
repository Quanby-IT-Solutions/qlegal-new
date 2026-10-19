"use client"

import * as React from "react"
import { toast } from "sonner"

import { formatEnpTin, type EnpVatRegistrationType } from "@repo/contracts"

import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { useUpdateAuthProfileMutation } from "@/features/onboarding/api/profile-onboarding.hooks"

import { EditableCard } from "./editable-card"

const VAT_LABELS: Record<EnpVatRegistrationType, string> = {
	vat: "VAT",
	non_vat: "Non-VAT",
}

export function EnpTaxInformationCard({
	savedVatRegistrationType,
	savedTin,
}: {
	savedVatRegistrationType: EnpVatRegistrationType
	savedTin: string | null
}) {
	const updateProfile = useUpdateAuthProfileMutation()
	const [vatDraft, setVatDraft] = React.useState<EnpVatRegistrationType>(savedVatRegistrationType)
	const [tinDraft, setTinDraft] = React.useState(savedTin ?? "")

	React.useEffect(() => {
		setVatDraft(savedVatRegistrationType)
		setTinDraft(savedTin ?? "")
	}, [savedVatRegistrationType, savedTin])

	async function save(): Promise<boolean> {
		const tin = tinDraft.trim()
		if (tin && !formatEnpTin(tin)) {
			toast.error("TIN must be 9 or 12 digits (e.g. 123-456-789-000).")
			return false
		}
		try {
			await updateProfile.mutateAsync({ vatRegistrationType: vatDraft, tin })
			toast.success("Tax information saved")
			return true
		} catch {
			toast.error("Could not save tax information")
			return false
		}
	}

	return (
		<EditableCard
			title="Tax information"
			onSave={save}
			onCancel={() => {
				setVatDraft(savedVatRegistrationType)
				setTinDraft(savedTin ?? "")
			}}
		>
			{editing =>
				editing ? (
					<div className="space-y-4">
						<div className="space-y-2">
							<Label>Tax registration</Label>
							<RadioGroup
								value={vatDraft}
								onValueChange={value => setVatDraft(value as EnpVatRegistrationType)}
								className="gap-2"
								disabled={updateProfile.isPending}
							>
								{(["non_vat", "vat"] as const).map(value => (
									<label key={value} className="flex items-center gap-2 text-sm">
										<RadioGroupItem value={value} aria-label={VAT_LABELS[value]} />
										{VAT_LABELS[value]}
									</label>
								))}
							</RadioGroup>
							<p className="text-muted-foreground text-xs leading-relaxed">
								VAT-registered ENPs add 12% VAT to client quotes. Quotes you already sent keep their
								current VAT.
							</p>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="enp-tin">TIN</Label>
							<Input
								id="enp-tin"
								inputMode="numeric"
								placeholder="123-456-789-000"
								value={tinDraft}
								onChange={e => setTinDraft(e.target.value)}
								disabled={updateProfile.isPending}
							/>
						</div>
					</div>
				) : (
					<dl className="divide-y rounded-lg border text-sm">
						<div className="flex items-center justify-between gap-3 px-3 py-2">
							<dt className="text-muted-foreground">Tax registration</dt>
							<dd className="font-medium">{VAT_LABELS[savedVatRegistrationType]}</dd>
						</div>
						<div className="flex items-center justify-between gap-3 px-3 py-2">
							<dt className="text-muted-foreground">TIN</dt>
							<dd className="font-medium tabular-nums">{savedTin || "Not set"}</dd>
						</div>
					</dl>
				)
			}
		</EditableCard>
	)
}
