"use client"

import type { RevisionAffiant, RevisionOverrides } from "@repo/contracts"

import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"

import { AFFIANT_FIELDS, affiantValue, setAffiantField, type AffiantField } from "../lib/overrides"
import { AFFIANT_FIELD_LABELS } from "../lib/revision-labels"

const ID_TYPES = [
	"Philippine Passport",
	"LTO Driver's License",
	"Philippine National ID",
	"UMID",
	"Postal ID",
	"SSS",
	"Voter's ID",
	"PhilHealth",
	"IBP",
	"NBI",
]

/** T-015 side panel: one card per existing signer row (the count is fixed). */
export function AffiantForm({
	affiants,
	overrides,
	disabled,
	onChange,
}: {
	affiants: RevisionAffiant[]
	overrides: RevisionOverrides
	disabled: boolean
	onChange: (next: RevisionOverrides) => void
}) {
	return (
		<div className="space-y-4">
			{affiants.map(affiant => (
				<fieldset key={affiant.index} className="bg-card space-y-3 rounded-lg border p-3">
					<legend className="px-1 text-sm font-medium">Signer {affiant.index + 1}</legend>
					{AFFIANT_FIELDS.map(field => (
						<AffiantInput
							key={field}
							affiant={affiant}
							field={field}
							value={affiantValue(overrides, affiant, field)}
							disabled={disabled}
							onChange={value => onChange(setAffiantField(overrides, affiant, field, value))}
						/>
					))}
				</fieldset>
			))}
		</div>
	)
}

function AffiantInput({
	affiant,
	field,
	value,
	disabled,
	onChange,
}: {
	affiant: RevisionAffiant
	field: AffiantField
	value: string
	disabled: boolean
	onChange: (value: string) => void
}) {
	const id = `affiant-${affiant.index}-${field}`
	const original = affiant[field]
	const changed = value !== original
	const label = AFFIANT_FIELD_LABELS[field] ?? field
	return (
		<div className={cn("space-y-1 rounded-md", changed && "bg-muted/50 p-2")}>
			<Label htmlFor={id}>{label}</Label>
			<Input
				id={id}
				value={value}
				disabled={disabled}
				list={field === "idType" ? "revision-id-types" : undefined}
				aria-invalid={field === "fullName" && !value.trim() ? true : undefined}
				onChange={event => onChange(event.target.value)}
			/>
			{field === "idType" ? (
				<datalist id="revision-id-types">
					{ID_TYPES.map(type => (
						<option key={type} value={type} />
					))}
					<option value="Other" />
				</datalist>
			) : null}
			{changed ? (
				<div className="flex flex-wrap items-center justify-between gap-2 text-xs">
					<span className="text-muted-foreground">Original: {original || "—"}</span>
					<button
						type="button"
						className="text-foreground underline underline-offset-2"
						disabled={disabled}
						onClick={() => onChange(original)}
					>
						Revert {label.toLowerCase()}
					</button>
				</div>
			) : null}
			{field === "fullName" && !value.trim() ? (
				<p className="text-xs text-red-700 dark:text-red-300">A signer name is required.</p>
			) : null}
		</div>
	)
}
