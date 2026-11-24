"use client"

import { FieldHelp } from "@/core/components/field-help"
import { Label } from "@/core/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/core/components/ui/select"
import { cn } from "@/core/lib/utils"

import {
	defaultTypeForNotarialCategory,
	notarialCategoryForType,
	optionsForNotarialCategory,
	type NotarialCategory,
	type NotarizationType,
} from "../lib/notarial-category"

const CATEGORY_OPTIONS: {
	value: NotarialCategory
	label: string
	description: string
}[] = [
	{
		value: "act",
		label: "Notarial Act",
		description: "Acknowledgment, jurat, oath, or signature witnessing.",
	},
	{
		value: "request",
		label: "Notarial Request",
		description: "Certified true copy, inspection, or reproduction.",
	},
]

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
	/** Optional override for the select row label (defaults to the act/request name). */
	optionLabel?: (type: NotarizationType, label: string) => string
}) {
	const category = notarialCategoryForType(value)
	const allowed = allowedTypes?.length ? new Set(allowedTypes) : null
	const typeOptions = optionsForNotarialCategory(category).filter(option =>
		allowed ? allowed.has(option.value) : true
	)
	const selectedLabel =
		typeOptions.find(option => option.value === value)?.label ??
		optionsForNotarialCategory(category).find(option => option.value === value)?.label ??
		value

	function selectCategory(next: NotarialCategory) {
		if (next === category) return
		const defaults = optionsForNotarialCategory(next).filter(option =>
			allowed ? allowed.has(option.value) : true
		)
		const nextType =
			(defaults[0]?.value as NotarizationType | undefined) ?? defaultTypeForNotarialCategory(next)
		onChange(nextType)
	}

	return (
		<div className="space-y-2" data-guide-field={guideAnchor}>
			<div className="flex items-center justify-between gap-2">
				<Label>Notarial act / request</Label>
				{compact && (
					<FieldHelp label="Notarial act and request explained">
						Notarial acts include acknowledgment, jurat, oath, and signature witnessing. Notarial
						requests include certified true copy, inspection, and reproduction.
					</FieldHelp>
				)}
			</div>
			<div
				className="grid gap-2 sm:grid-cols-2"
				role="radiogroup"
				aria-label="Notarial act or request"
			>
				{CATEGORY_OPTIONS.map(option => {
					const selected = category === option.value
					return (
						<button
							key={option.value}
							id={`${idPrefix}-${option.value}`}
							type="button"
							role="radio"
							aria-checked={selected}
							disabled={disabled}
							onClick={() => selectCategory(option.value)}
							className={cn(
								"hover:bg-muted/50 flex w-full flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors disabled:opacity-50",
								compact && "h-10 justify-center py-0",
								selected
									? "border-primary bg-primary/5 ring-primary/25 ring-1"
									: "border-border/80 bg-background"
							)}
						>
							<span className="text-sm font-medium">{option.label}</span>
							<span className={compact ? "sr-only" : "text-muted-foreground text-xs leading-snug"}>
								{option.description}
							</span>
						</button>
					)
				})}
			</div>
			<div className={compact ? "space-y-1.5" : undefined}>
				{compact && (
					<Label htmlFor={`${idPrefix}-type`}>
						{category === "act" ? "Notarial act" : "Notarial request"}
					</Label>
				)}
				<Select
					value={value}
					onValueChange={next => onChange(next as NotarizationType)}
					disabled={disabled || typeOptions.length === 0}
				>
					<SelectTrigger
						id={`${idPrefix}-type`}
						className={cn("w-full", compact && "h-10")}
						aria-label={category === "act" ? "Notarial act" : "Notarial request"}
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
			</div>
		</div>
	)
}
