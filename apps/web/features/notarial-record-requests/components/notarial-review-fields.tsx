"use client"

import * as React from "react"

import { Label } from "@/core/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/core/components/ui/native-select"

/** RON-146: a labelled select over a fixed option list ("" means not set). */
export function ChoiceField<T extends string>({
	id,
	label,
	options,
	labels,
	value,
	onChange,
	disabled,
	placeholder = "Choose…",
}: {
	id: string
	label: string
	options: readonly T[]
	labels: Record<T, string>
	value: T | null
	onChange: (value: T | null) => void
	disabled?: boolean
	placeholder?: string
}) {
	return (
		<div className="space-y-1.5">
			<Label htmlFor={id} className="text-xs font-medium">
				{label}
			</Label>
			<NativeSelect
				id={id}
				className="w-full"
				value={value ?? ""}
				disabled={disabled}
				onChange={e => onChange(e.target.value ? (e.target.value as T) : null)}
			>
				<NativeSelectOption value="">{placeholder}</NativeSelectOption>
				{options.map(option => (
					<NativeSelectOption key={option} value={option}>
						{labels[option]}
					</NativeSelectOption>
				))}
			</NativeSelect>
		</div>
	)
}

/** A titled block inside the review panels. */
export function ReviewSection({
	title,
	description,
	children,
}: {
	title: string
	description?: string
	children: React.ReactNode
}) {
	return (
		<section className="space-y-3 rounded-xl border p-3">
			<div>
				<h3 className="text-sm font-semibold">{title}</h3>
				{description ? <p className="text-muted-foreground text-xs">{description}</p> : null}
			</div>
			{children}
		</section>
	)
}
