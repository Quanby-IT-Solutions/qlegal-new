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
import { MobilePickerSheet, useMobilePickerSheet } from "@/core/components/ui/mobile-picker-sheet"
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
	/** Shown under the free-text field after Others is selected. */
	otherDescription?: string
	/** Combobox validation message (QUA-309 / FEAT-018). */
	error?: string
	/** Free-text Other name validation message. */
	customTitleError?: string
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
	error,
	customTitleError,
}: DocumentInstrumentSelectProps) {
	const [open, setOpen] = React.useState(false)
	const showOther = selected === otherValue
	const customName = customTitle.trim()
	const otherLabel = options.find(option => option.value === otherValue)?.label ?? "Others"
	const selectedLabel = showOther
		? customName
			? `${otherLabel} — ${customName}`
			: otherLabel
		: (options.find(option => option.value === selected)?.label ?? null)
	const errorId = error ? `${id}-error` : undefined
	const customErrorId = customTitleError ? `${id}-other-error` : undefined

	const mobileSheet = useMobilePickerSheet()
	const triggerProps = {
		id,
		"role": "combobox",
		"aria-expanded": open,
		"aria-controls": `${id}-listbox`,
		"aria-invalid": error ? true : undefined,
		"aria-describedby": errorId,
		"className": cn(
			"border-input focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 dark:hover:bg-input/50 flex min-h-9 w-full items-center justify-between gap-2 rounded-lg border bg-transparent px-2.5 py-2 text-sm transition-colors outline-none select-none focus-visible:ring-3",
			!selectedLabel && "text-muted-foreground",
			error &&
				"border-destructive ring-destructive/20 dark:border-destructive/50 dark:ring-destructive/40 ring-3"
		),
		disabled,
	} as const
	const triggerContent = (
		<>
			<span className="min-w-0 flex-1 text-left leading-snug text-wrap">
				{selectedLabel ?? placeholder}
			</span>
			<HugeiconsIcon
				icon={UnfoldMoreIcon}
				strokeWidth={2}
				className="text-muted-foreground size-4 shrink-0"
			/>
		</>
	)

	return (
		<div className="space-y-1.5">
			{label ? <Label htmlFor={id}>{label}</Label> : null}
			{mobileSheet ? (
				<>
					<button
						type="button"
						{...triggerProps}
						aria-haspopup="dialog"
						onClick={() => setOpen(true)}
					>
						{triggerContent}
					</button>
					<MobilePickerSheet
						open={open}
						onOpenChange={setOpen}
						title={label || "Select document type"}
						searchPlaceholder="Search document types…"
						emptyText="No document type found."
						listId={`${id}-listbox`}
						options={options.map(option => ({
							key: option.value,
							label: option.label,
							text: option.label,
							selected: selected === option.value,
						}))}
						onSelect={onSelectedChange}
					/>
				</>
			) : (
				/* modal={false}: searchable list must work inside Upload Document dialog */
				<Popover open={open} onOpenChange={setOpen} modal={false}>
					<PopoverTrigger {...triggerProps}>{triggerContent}</PopoverTrigger>
					<PopoverContent
						align="start"
						sideOffset={4}
						className="z-[100] w-(--anchor-width) min-w-[min(100%,20rem)] gap-0 overflow-hidden p-0 shadow-lg"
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
											className="items-start py-2.5 whitespace-normal"
										>
											<span className="min-w-0 flex-1 leading-snug">{option.label}</span>
										</CommandItem>
									))}
								</CommandGroup>
							</CommandList>
						</Command>
					</PopoverContent>
				</Popover>
			)}
			{error ? (
				<p id={errorId} className="text-destructive text-xs font-medium" role="alert">
					{error}
				</p>
			) : null}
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
						aria-invalid={customTitleError ? true : undefined}
						aria-describedby={
							[customErrorId, `${id}-other-description`].filter(Boolean).join(" ") || undefined
						}
						maxLength={otherMaxLength}
						className="bg-background text-foreground"
					/>
					<p id={`${id}-other-description`} className="text-muted-foreground text-xs">
						{otherDescription}
					</p>
					{customTitleError ? (
						<p id={customErrorId} className="text-destructive text-xs font-medium" role="alert">
							{customTitleError}
						</p>
					) : null}
				</div>
			) : null}
		</div>
	)
}
