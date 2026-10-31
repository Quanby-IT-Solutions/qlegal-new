"use client"

import * as React from "react"
import { UnfoldMoreIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@/core/components/ui/command"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { cn } from "@/core/lib/utils"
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
	disabled?: boolean
	options?: ReadonlyArray<{ value: string; label: string }>
	/** Option value that reveals the free-text name. */
	otherValue?: string
	/** Max length of the free-text name. */
	otherMaxLength?: number
	/** Shown under the free-text field after Other is selected. */
	otherDescription?: string
}

export function DocumentInstrumentSelect({
	id = "document-instrument",
	label = "Document type",
	selected,
	customTitle,
	onSelectedChange,
	onCustomTitleChange,
	placeholder = "Select document type",
	disabled = false,
	options = DOCUMENT_INSTRUMENT_OPTIONS,
	otherValue = DOCUMENT_INSTRUMENT_OTHER_VALUE,
	otherMaxLength = 255,
	otherDescription = "Type the name as it should appear on the request.",
}: DocumentInstrumentSelectProps) {
	const [open, setOpen] = React.useState(false)
	const showOther = selected === otherValue
	const customName = customTitle.trim()
	const selectedLabel = showOther
		? customName
			? `Other — ${customName}`
			: "Other"
		: (options.find(option => option.value === selected)?.label ?? null)

	return (
		<div className="space-y-1.5">
			{label ? <Label htmlFor={id}>{label}</Label> : null}
			{/* modal={false}: searchable list must work inside Upload Document dialog */}
			<Popover open={open} onOpenChange={setOpen} modal={false}>
				<PopoverTrigger
					id={id}
					role="combobox"
					aria-expanded={open}
					aria-controls={`${id}-listbox`}
					className={cn(
						"border-input focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 dark:hover:bg-input/50 focus-visible:ring-3 flex min-h-9 w-full select-none items-center justify-between gap-2 rounded-lg border bg-transparent px-2.5 py-2 text-sm outline-none transition-colors",
						!selectedLabel && "text-muted-foreground"
					)}
					disabled={disabled}
				>
					<span className="min-w-0 flex-1 text-wrap text-left leading-snug">
						{selectedLabel ?? placeholder}
					</span>
					<HugeiconsIcon
						icon={UnfoldMoreIcon}
						strokeWidth={2}
						className="text-muted-foreground size-4 shrink-0"
					/>
				</PopoverTrigger>
				<PopoverContent
					align="start"
					sideOffset={4}
					className="w-(--anchor-width) z-[100] min-w-[min(100%,20rem)] gap-0 overflow-hidden p-0 shadow-lg"
				>
					<Command className="rounded-lg">
						<CommandInput placeholder="Search document types…" />
						<CommandList id={`${id}-listbox`} className="max-h-64">
							<CommandEmpty>No document type found.</CommandEmpty>
							<CommandGroup>
								{options.map(option => (
									<CommandItem
										key={option.value}
										value={option.label}
										data-checked={selected === option.value || undefined}
										onSelect={() => {
											onSelectedChange(option.value)
											setOpen(false)
										}}
										className="items-start whitespace-normal py-2.5"
									>
										<span className="min-w-0 flex-1 leading-snug">{option.label}</span>
									</CommandItem>
								))}
							</CommandGroup>
						</CommandList>
					</Command>
				</PopoverContent>
			</Popover>
			{showOther ? (
				<div className="space-y-1.5 pt-1">
					<Label htmlFor={`${id}-other`}>Document type name</Label>
					<Input
						id={`${id}-other`}
						placeholder="For example, Deed of Assignment"
						value={customTitle}
						onChange={e => onCustomTitleChange(e.target.value)}
						disabled={disabled}
						autoComplete="off"
						aria-required="true"
						maxLength={otherMaxLength}
						className="bg-background text-foreground"
					/>
					<p className="text-muted-foreground text-xs">{otherDescription}</p>
				</div>
			) : null}
		</div>
	)
}
