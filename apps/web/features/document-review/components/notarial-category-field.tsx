"use client"

import { FieldHelp } from "@/core/components/field-help"
import { Label } from "@/core/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/core/components/ui/select"
import { cn } from "@/core/lib/utils"

import {
	NOTARIAL_ACT_TYPE_OPTIONS,
	NOTARIAL_REQUEST_TYPE_OPTIONS,
	notarialCategoryForType,
	type NotarizationType,
} from "../lib/notarial-category"

const LEGACY_REQUEST_LABELS: Record<string, string> = {
	copy_certification: "Certified True Copy",
	...Object.fromEntries(NOTARIAL_REQUEST_TYPE_OPTIONS.map(option => [option.value, option.label])),
}

/**
 * The notarial act for new work: Acknowledgment, Jurat, Oath / Affirmation or Signature
 * Witnessing (RON-143). Certified True Copy, inspection and reproduction start from the notarized
 * record on Notarized, never from here. An existing record of one of those types still shows its
 * label so it can finish on its old flow.
 */
export function NotarialCategoryField({
	idPrefix = "notarial-category",
	value,
	onChange,
	disabled,
	/** When set, only these values appear in the type dropdown (ENP specializations). */
	allowedTypes,
	optionLabel,
	guideAnchor,
	compact = false,
}: {
	/** `data-guide-field` for the guided upload; omitted everywhere else. */
	compact?: boolean
	guideAnchor?: string
	idPrefix?: string
	value: NotarizationType
	onChange: (next: NotarizationType) => void
	disabled?: boolean
	allowedTypes?: readonly string[]
	/** Optional override for the select row label (defaults to the act name). */
	optionLabel?: (type: NotarizationType, label: string) => string
}) {
	const allowed = allowedTypes?.length ? new Set(allowedTypes) : null
	const filtered = NOTARIAL_ACT_TYPE_OPTIONS.filter(option => (allowed ? allowed.has(option.value) : true))
	const typeOptions = filtered.length > 0 ? filtered : NOTARIAL_ACT_TYPE_OPTIONS
	const legacyLabel =
		notarialCategoryForType(value) === "request" ? (LEGACY_REQUEST_LABELS[value] ?? value) : null
	const selectedLabel =
		NOTARIAL_ACT_TYPE_OPTIONS.find(option => option.value === value)?.label ?? legacyLabel ?? value

	return (
		<div className="space-y-2" data-guide-field={guideAnchor}>
			<div className="flex items-center justify-between gap-2">
				<Label htmlFor={`${idPrefix}-type`}>Notarial act</Label>
				{compact && (
					<FieldHelp label="Notarial acts explained">
						Notarial acts are acknowledgment, jurat, oath / affirmation, and signature witnessing. To
						request a certified true copy, inspection, or reproduction of a notarized document, open
						it from Notarized.
					</FieldHelp>
				)}
			</div>
			<Select
				value={value}
				onValueChange={next => onChange(next as NotarizationType)}
				disabled={disabled}
			>
				<SelectTrigger
					id={`${idPrefix}-type`}
					className={cn("w-full", compact && "h-10")}
					aria-label="Notarial act"
				>
					{optionLabel ? optionLabel(value, selectedLabel) : selectedLabel}
				</SelectTrigger>
				<SelectContent>
					{typeOptions.map(option => (
						<SelectItem key={option.value} value={option.value}>
							{optionLabel ? optionLabel(option.value, option.label) : option.label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			{legacyLabel ? (
				<p className="text-muted-foreground text-xs">
					This existing record is a {legacyLabel}. New requests start from Notarized.
				</p>
			) : null}
		</div>
	)
}
