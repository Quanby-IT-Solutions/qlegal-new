"use client"

import * as React from "react"

import {
	isRetiredLegalExpertiseField,
	LEGAL_EXPERTISE_FIELDS,
	LEGAL_EXPERTISE_OTHER_LABELS,
} from "@repo/contracts"

import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { useNotaryDirectoryQuery } from "@/features/appointments/api/appointments.hooks"

/**
 * Which fields of law a consultation is about.
 *
 * **The lawyers' profiles are the list.** Options are the specializations lawyers on the
 * platform have actually ticked, so every field a client can choose is one somebody
 * practises — and the two sides cannot drift apart, because there is only one side. A
 * lawyer who adds an area of their own appears here the moment they save it; the grouped
 * presets stand in only while the directory is loading or empty, so the screen is never a
 * blank list.
 *
 * The two free-text rows stay regardless: nobody is made to misfile their own problem to
 * get past this screen, and a field nobody covers yet is worth knowing about. What a client
 * types is stored as an ordinary value beside the chosen ones — a lawyer's own
 * specializations have always allowed the same.
 */
export function LegalExpertiseFieldsPicker({
	value,
	onChange,
	disabled = false,
}: {
	value: string[]
	onChange: (value: string[]) => void
	disabled?: boolean
}) {
	// Lawyers taking consultations, and the fields they say they practise.
	const lawyersQuery = useNotaryDirectoryQuery({ listing: "lawyers", purpose: "consultation" })
	const offered = React.useMemo(() => {
		const fields = (lawyersQuery.data ?? []).flatMap(lawyer => lawyer.legalSpecializations ?? [])
		const unique = [
			...new Set(
				fields
					.map(field => field.trim())
					.filter(Boolean)
					.filter(field => !isRetiredLegalExpertiseField(field))
			),
		].sort((a, b) => a.localeCompare(b))
		return unique.length > 0 ? unique : [...LEGAL_EXPERTISE_FIELDS]
	}, [lawyersQuery.data])

	const offeredSet = new Set(offered)
	const selected = new Set(value.filter(field => offeredSet.has(field)))

	// The two rows are free text, so they live here; what leaves the component is one list.
	const [otherPracticeAreas, setOtherPracticeAreas] = React.useState("")
	const [otherExpertise, setOtherExpertise] = React.useState("")

	function emit(next: { chosen?: Set<string>; practiceAreas?: string; expertise?: string }): void {
		const chosen = next.chosen ?? selected
		const typed = [
			(next.practiceAreas ?? otherPracticeAreas).trim(),
			(next.expertise ?? otherExpertise).trim(),
		].filter(field => field.length > 0 && !isRetiredLegalExpertiseField(field))
		onChange([...offered.filter(field => chosen.has(field)), ...typed])
	}

	function toggle(field: string, checked: boolean): void {
		const chosen = new Set(selected)
		if (checked) chosen.add(field)
		else chosen.delete(field)
		emit({ chosen })
	}

	return (
		<section aria-labelledby="legal-expertise-fields-title" className="space-y-3">
			<div className="space-y-1">
				<h3 id="legal-expertise-fields-title" className="text-sm font-semibold tracking-tight">
					Select Area of Practice
				</h3>
				<p className="text-muted-foreground text-sm">Select the field that your concern falls:</p>
			</div>

			<div className="grid gap-2 sm:grid-cols-2">
				{offered.map(field => {
					const id = `legal-expertise-${field.toLowerCase().replace(/[^a-z]+/g, "-")}`
					return (
						<div key={field} className="flex items-start gap-2.5">
							<Checkbox
								id={id}
								className="mt-0.5"
								checked={selected.has(field)}
								disabled={disabled}
								onCheckedChange={checked => toggle(field, checked === true)}
								aria-label={field}
							/>
							<Label htmlFor={id} className="cursor-pointer text-sm leading-5 font-normal">
								{field}
							</Label>
						</div>
					)
				})}
			</div>

			<div className="grid gap-3 sm:grid-cols-2">
				<div className="space-y-1.5">
					<Label htmlFor="legal-expertise-other-practice-areas" className="text-sm font-normal">
						{LEGAL_EXPERTISE_OTHER_LABELS.practiceAreas}
					</Label>
					<Input
						id="legal-expertise-other-practice-areas"
						value={otherPracticeAreas}
						disabled={disabled}
						maxLength={80}
						onChange={e => {
							setOtherPracticeAreas(e.target.value)
							emit({ practiceAreas: e.target.value })
						}}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="legal-expertise-other" className="text-sm font-normal">
						{LEGAL_EXPERTISE_OTHER_LABELS.expertise}
					</Label>
					<Input
						id="legal-expertise-other"
						value={otherExpertise}
						disabled={disabled}
						maxLength={80}
						onChange={e => {
							setOtherExpertise(e.target.value)
							emit({ expertise: e.target.value })
						}}
					/>
				</div>
			</div>
		</section>
	)
}
