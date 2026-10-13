"use client"

import * as React from "react"
import { Add01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	LEGAL_SPECIALIZATION_MAX_LENGTH,
	LEGAL_EXPERTISE_FIELDS,
	LEGAL_SPECIALIZATIONS_MAX,
	normalizeLegalSpecializations,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"
import { useUpdateAuthProfileMutation } from "@/features/onboarding/api/profile-onboarding.hooks"

import { EditableCard } from "./editable-card"

function containsIgnoreCase(list: readonly string[], value: string): boolean {
	const key = value.trim().toLowerCase()
	return list.some(item => item.toLowerCase() === key)
}

export function EnpLegalSpecializationsCard({ saved }: { saved: readonly string[] }) {
	const updateProfile = useUpdateAuthProfileMutation()
	const [selected, setSelected] = React.useState<string[]>(() => [...saved])
	const [customDraft, setCustomDraft] = React.useState("")

	const savedKey = saved.join("\u0000")
	React.useEffect(() => {
		setSelected(savedKey ? savedKey.split("\u0000") : [])
	}, [savedKey])

	const atLimit = selected.length >= LEGAL_SPECIALIZATIONS_MAX
	const customOptions = selected.filter(
		value => !containsIgnoreCase(LEGAL_EXPERTISE_FIELDS, value)
	)

	function toggle(value: string) {
		setSelected(previous => {
			if (containsIgnoreCase(previous, value)) {
				return previous.filter(item => item.toLowerCase() !== value.toLowerCase())
			}
			if (previous.length >= LEGAL_SPECIALIZATIONS_MAX) return previous
			return [...previous, value]
		})
	}

	function addCustom() {
		const value = customDraft.trim().replace(/\s+/g, " ")
		if (!value) return
		if (containsIgnoreCase(selected, value)) {
			setCustomDraft("")
			return
		}
		if (atLimit) {
			toast.error(`You can add up to ${LEGAL_SPECIALIZATIONS_MAX} specializations.`)
			return
		}
		setSelected(previous => [...previous, value])
		setCustomDraft("")
	}

	async function save(): Promise<boolean> {
		try {
			await updateProfile.mutateAsync({
				legalSpecializations: normalizeLegalSpecializations(selected),
			})
			toast.success("Legal specializations saved")
			return true
		} catch {
			toast.error("Could not save legal specializations")
			return false
		}
	}

	return (
		<EditableCard
			title="Legal Specializations"
			onSave={save}
			onCancel={() => {
				setSelected([...saved])
				setCustomDraft("")
			}}
		>
			{editing =>
				editing ? (
					<div className="space-y-4">
						<p className="text-muted-foreground text-xs leading-relaxed">
							Pick the areas of law you practice. Clients choose from this same list when they
							describe a consultation, so what you tick here is what they are matched against.
							Anything you have added of your own stays; up to {LEGAL_SPECIALIZATIONS_MAX}.
						</p>
						<div className="flex flex-wrap gap-1.5">
							{[...LEGAL_EXPERTISE_FIELDS, ...customOptions].map(option => {
								const active = containsIgnoreCase(selected, option)
								return (
									<button
										key={option}
										type="button"
										aria-pressed={active}
										disabled={!active && atLimit}
										onClick={() => toggle(option)}
										className={cn(
											"rounded-full border px-2.5 py-1 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50",
											active
												? "border-primary bg-primary text-primary-foreground"
												: "border-border hover:bg-muted"
										)}
									>
										{option}
									</button>
								)
							})}
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="legal-specialization-custom">Add another specialization</Label>
							<div className="flex gap-2">
								<Input
									id="legal-specialization-custom"
									value={customDraft}
									maxLength={LEGAL_SPECIALIZATION_MAX_LENGTH}
									placeholder="e.g. Maritime Law"
									disabled={atLimit}
									onChange={e => setCustomDraft(e.target.value)}
									onKeyDown={e => {
										if (e.key === "Enter") {
											e.preventDefault()
											addCustom()
										}
									}}
								/>
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={atLimit || !customDraft.trim()}
									onClick={addCustom}
								>
									<HugeiconsIcon icon={Add01Icon} className="size-4" strokeWidth={2} />
									Add
								</Button>
							</div>
						</div>
					</div>
				) : saved.length > 0 ? (
					<div className="flex flex-wrap gap-1.5">
						{saved.map(value => (
							<Badge key={value} variant="outline" className="font-normal">
								{value}
							</Badge>
						))}
					</div>
				) : (
					<p className="text-muted-foreground text-sm">
						No specializations yet. Click Edit to add the areas of law you practice.
					</p>
				)
			}
		</EditableCard>
	)
}
