"use client"

import * as React from "react"
import { PencilEdit02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { RevisionAffiant, RevisionOverrides } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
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

/** `signer.<index>.<field>`: the key a signer field uses in the counter and "Go to field". */
export const signerKey = (index: number, field: AffiantField) => `signer.${index}.${field}`
export const affiantInputId = (index: number, field: AffiantField) => `affiant-${index}-${field}`
const affiantRowId = (index: number, field: AffiantField) => `affiant-row-${index}-${field}`

/**
 * T-015 side panel: one card per existing signer row (the count is fixed). In Certificate details
 * (`compact`) unchanged fields are one-line rows that expand to the input, like the other rows.
 */
export function AffiantForm({
	affiants,
	originalAffiants,
	overrides,
	disabled,
	onChange,
	compact = false,
	isOpen,
	onOpenChange,
	visible,
}: {
	affiants: RevisionAffiant[]
	/** Signer rows on the original sealed copy (Restore original). */
	originalAffiants?: RevisionAffiant[]
	overrides: RevisionOverrides
	disabled: boolean
	onChange: (next: RevisionOverrides) => void
	compact?: boolean
	/** Compact mode: whether a field row is expanded (key from `signerKey`). */
	isOpen?: (key: string) => boolean | undefined
	onOpenChange?: (key: string, open: boolean) => void
	/** Search and "Show changed only": which fields to show. */
	visible?: (affiant: RevisionAffiant, field: AffiantField) => boolean
}) {
	return (
		<div className={compact ? "space-y-3" : "space-y-4"}>
			{affiants.map(affiant => {
				const fields = AFFIANT_FIELDS.filter(field => visible?.(affiant, field) ?? true)
				if (!fields.length) return null
				const original = originalAffiants?.find(item => item.index === affiant.index) ?? affiant
				return (
					<fieldset
						key={affiant.index}
						className={cn("bg-card space-y-3 rounded-lg border p-3", compact && "space-y-1 p-2")}
					>
						<legend className="px-1 text-sm font-medium">Signer {affiant.index + 1}</legend>
						{fields.map(field => (
							<AffiantInput
								key={field}
								affiant={affiant}
								original={original[field]}
								field={field}
								value={affiantValue(overrides, affiant, field)}
								disabled={disabled}
								compact={compact}
								open={isOpen?.(signerKey(affiant.index, field))}
								onOpenChange={open => onOpenChange?.(signerKey(affiant.index, field), open)}
								onChange={value => onChange(setAffiantField(overrides, affiant, field, value))}
							/>
						))}
					</fieldset>
				)
			})}
		</div>
	)
}

function AffiantInput({
	affiant,
	original,
	field,
	value,
	disabled,
	compact,
	open,
	onOpenChange,
	onChange,
}: {
	affiant: RevisionAffiant
	original: string
	field: AffiantField
	value: string
	disabled: boolean
	compact: boolean
	open?: boolean
	onOpenChange: (open: boolean) => void
	onChange: (value: string) => void
}) {
	const id = affiantInputId(affiant.index, field)
	const current = affiant[field]
	const changed = value !== current
	const missing = field === "fullName" && !value.trim()
	const label = AFFIANT_FIELD_LABELS[field] ?? field
	const expanded = !compact || (open ?? (changed || missing))

	if (!expanded) {
		return (
			<button
				id={affiantRowId(affiant.index, field)}
				type="button"
				aria-expanded={false}
				aria-label={`${label}, ${value || "blank"}, edit`}
				className="hover:bg-muted/40 flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-sm"
				onClick={() => {
					onOpenChange(true)
					window.requestAnimationFrame(() => document.getElementById(id)?.focus())
				}}
			>
				<span className="min-w-0 flex-1">
					<span className="text-muted-foreground block text-xs">{label}</span>
					<span className="text-foreground block truncate">{value || "—"}</span>
				</span>
				<HugeiconsIcon
					icon={PencilEdit02Icon}
					strokeWidth={2}
					className="text-muted-foreground size-4 shrink-0"
					aria-hidden
				/>
			</button>
		)
	}

	return (
		<div
			data-signer-key={signerKey(affiant.index, field)}
			className={cn(
				"space-y-1 rounded-md",
				changed && (compact ? "bg-muted/40 border-l-2 border-amber-700 p-2" : "bg-muted/50 p-2")
			)}
			onKeyDown={event => {
				if (!compact || event.key !== "Escape") return
				event.stopPropagation()
				onOpenChange(false)
				window.requestAnimationFrame(() =>
					document.getElementById(affiantRowId(affiant.index, field))?.focus()
				)
			}}
		>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<Label htmlFor={id}>{label}</Label>
				{changed ? <Badge variant="secondary">Changed</Badge> : null}
			</div>
			<Input
				id={id}
				value={value}
				disabled={disabled}
				list={field === "idType" ? "revision-id-types" : undefined}
				aria-invalid={missing ? true : undefined}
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
			{changed || original !== current ? (
				<p className="text-muted-foreground text-xs">Original: {original || "—"}</p>
			) : null}
			{changed || (original !== current && value !== original) ? (
				<div className="flex flex-wrap gap-3 text-xs">
					{changed ? (
						<button
							type="button"
							className="text-foreground underline underline-offset-2"
							aria-label={`Undo ${label.toLowerCase()}, signer ${affiant.index + 1}`}
							disabled={disabled}
							onClick={() => onChange(current)}
						>
							Undo
						</button>
					) : null}
					{original !== current && value !== original ? (
						<button
							type="button"
							className="text-foreground underline underline-offset-2"
							aria-label={`Restore original ${label.toLowerCase()}, signer ${affiant.index + 1}`}
							disabled={disabled}
							onClick={() => onChange(original)}
						>
							Restore original
						</button>
					) : null}
				</div>
			) : null}
			{missing ? (
				<p className="text-xs text-red-700 dark:text-red-300">A signer name is required.</p>
			) : null}
		</div>
	)
}
