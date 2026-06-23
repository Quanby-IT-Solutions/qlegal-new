"use client"

import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import {
	DOCUMENT_INSTRUMENT_OPTIONS,
	DOCUMENT_INSTRUMENT_OTHER_VALUE,
} from "@/features/legal-templates/lib/document-instrument-options"

interface DocumentInstrumentSelectProps {
	id?: string
	label?: string
	selected: string
	customTitle: string
	onSelectedChange: (value: string) => void
	onCustomTitleChange: (value: string) => void
	placeholder?: string
}

export function DocumentInstrumentSelect({
	id = "document-instrument",
	label = "Document type",
	selected,
	customTitle,
	onSelectedChange,
	onCustomTitleChange,
	placeholder = "Select document type",
}: DocumentInstrumentSelectProps) {
	const showOther = selected === DOCUMENT_INSTRUMENT_OTHER_VALUE

	return (
		<div className="space-y-1.5">
			<Label htmlFor={id}>{label}</Label>
			<Select
				value={selected ? selected : null}
				onValueChange={value => onSelectedChange(value ?? "")}
			>
				<SelectTrigger id={id} className="w-full">
					<SelectValue>{selected || placeholder}</SelectValue>
				</SelectTrigger>
				<SelectContent>
					{DOCUMENT_INSTRUMENT_OPTIONS.map(option => (
						<SelectItem key={option.value} value={option.value}>
							{option.label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			{showOther ? (
				<Input
					id={`${id}-other`}
					placeholder="Describe your document"
					value={customTitle}
					onChange={e => onCustomTitleChange(e.target.value)}
					autoComplete="off"
				/>
			) : null}
		</div>
	)
}
