"use client"

import * as React from "react"

import { parseStaffOfwRegistrationNotes } from "@repo/contracts"

function IntakeItem({ label, value }: { label: string; value: string }) {
	return (
		<div className="min-w-0">
			<dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</dt>
			<dd className="mt-1 text-sm wrap-break-word whitespace-pre-wrap">{value}</dd>
		</div>
	)
}

/**
 * Registration intake captured on staff OFW booking (legal concern + notes block).
 * Shown on ENP and client appointment detail surfaces.
 */
export function AppointmentRegistrationIntakeSection({
	description,
	notes,
}: {
	description: string | null | undefined
	notes: string | null | undefined
}) {
	const legalConcern = description?.trim() || null
	const parsed = React.useMemo(() => parseStaffOfwRegistrationNotes(notes), [notes])
	const rawNotes = !parsed && notes?.trim() ? notes.trim() : null

	const fields: { label: string; value: string }[] = []
	if (legalConcern) {
		fields.push({ label: "Tell Us About Your Legal Concern", value: legalConcern })
	}
	if (parsed?.countryOfResidence) {
		fields.push({ label: "Country of residence", value: parsed.countryOfResidence })
	}
	if (parsed?.areasOfPractice) {
		fields.push({ label: "Area of practice", value: parsed.areasOfPractice })
	}
	if (parsed?.registrationPreferredTimesNote) {
		fields.push({
			label: "Registration preferred times",
			value: parsed.registrationPreferredTimesNote,
		})
	}
	if (parsed?.phone1) {
		fields.push({ label: "Phone 1", value: parsed.phone1 })
	}
	if (parsed?.phone2) {
		fields.push({ label: "Phone 2", value: parsed.phone2 })
	}
	if (parsed?.jobTitle) {
		fields.push({ label: "Job title", value: parsed.jobTitle })
	}
	if (parsed?.company) {
		fields.push({ label: "Company", value: parsed.company })
	}
	if (rawNotes) {
		fields.push({ label: "Notes", value: rawNotes })
	}

	if (fields.length === 0) return null

	return (
		<section aria-labelledby="registration-intake-heading" className="space-y-3">
			<h3 id="registration-intake-heading" className="text-sm font-semibold">
				Registration details
			</h3>
			<dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
				{fields.map(field => (
					<div
						key={field.label}
						className={
							field.label === "Tell Us About Your Legal Concern" || field.label === "Notes"
								? "sm:col-span-2"
								: undefined
						}
					>
						<IntakeItem label={field.label} value={field.value} />
					</div>
				))}
			</dl>
		</section>
	)
}
