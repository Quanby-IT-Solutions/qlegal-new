"use client"

import * as React from "react"

import { LEGAL_EXPERTISE_FIELDS, LEGAL_EXPERTISE_OTHER_LABELS } from "@repo/contracts"

import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"

/**
 * Which fields of law a consultation is about, in the client's words.
 *
 * **Ten groups, not the lawyer's sixteen.** A lawyer tags their profile with named practice
 * areas; a client with a problem does not know whether it is Civil, Commercial or Property
 * law, so the list is grouped the way someone describing a concern would think. The two
 * free-text rows are the point of the whole thing: nobody is made to misfile their own
 * problem to get past this screen.
 *
 * The typed entries are stored as ordinary values beside the chosen ones — a lawyer's own
 * specializations have always allowed the same — so nothing downstream has to know which
 * row a field came from.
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
	const preset = new Set<string>(LEGAL_EXPERTISE_FIELDS)
	const selected = new Set(value.filter(field => preset.has(field)))

	// The two rows are free text, so they live here; what leaves the component is one list.
	const [otherPracticeAreas, setOtherPracticeAreas] = React.useState("")
	const [otherExpertise, setOtherExpertise] = React.useState("")

	function emit(next: {
		chosen?: Set<string>
		practiceAreas?: string
		expertise?: string
	}): void {
		const chosen = next.chosen ?? selected
		const typed = [
			(next.practiceAreas ?? otherPracticeAreas).trim(),
			(next.expertise ?? otherExpertise).trim(),
		].filter(Boolean)
		onChange([...LEGAL_EXPERTISE_FIELDS.filter(field => chosen.has(field)), ...typed])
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
					Select Fields of Legal Expertise
				</h3>
				<p className="text-muted-foreground text-sm">Select the field that your concern falls:</p>
			</div>

			<div className="grid gap-2 sm:grid-cols-2">
				{LEGAL_EXPERTISE_FIELDS.map(field => {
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
