"use client"

import * as React from "react"
import { Calendar03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import {
	SavedDocumentClearButton,
	SavedDocumentSaveButtons,
	SavedDocumentStatus,
	useIsSavedDocumentOpen,
	useOpenedDocumentJson,
	useReportDocumentData,
	WorkingDraftOnly,
} from "@/features/legal-templates/components/saved-document"
import { formatDeedDate, parseDeedDate } from "@/features/legal-templates/lib/deed-date"
import { marginColumns } from "@/features/legal-templates/lib/deed-of-absolute-sale-wording"
import {
	ENF_DESCRIPTION,
	ENF_NAME,
	ENF_SUFFIX,
	NOTARIZATION_TYPES,
} from "@/features/legal-templates/lib/notarial-venue"
import type { NotarizationType } from "@/features/legal-templates/types"

export const CIVIL_STATUS_OPTIONS = [
	"single",
	"married",
	"widowed",
	"legally separated",
	"annulled",
]
export const CITIZENSHIP_OPTIONS = ["Filipino", "American", "Chinese", "Japanese", "Korean"]
export const PRONOUN_OPTIONS = ["his", "her"]
const OTHER_OPTION = "__other__"

const capitalize = (value: string) => value.replace(/\b\w/g, char => char.toUpperCase())

function focusInput(inputId: string) {
	const input = document.getElementById(inputId)
	if (!(input instanceof HTMLElement)) return
	input.scrollIntoView({ block: "center", behavior: "smooth" })
	input.focus({ preventScroll: true })
}

/**
 * A fillable value in the preview. Clicking it jumps to the input that fills it.
 * A span rather than a <button>: browsers lay buttons out as boxes, which breaks a long value
 * out of the sentence around it (e.g. pushing a quote mark onto its own line).
 */
export function Blank({
	value,
	inputId,
	fallback = "_______________",
	className,
}: {
	value: string
	inputId: string
	fallback?: string
	className?: string
}) {
	return (
		<span
			role="button"
			tabIndex={0}
			onClick={() => focusInput(inputId)}
			onKeyDown={event => {
				if (event.key !== "Enter" && event.key !== " ") return
				event.preventDefault()
				focusInput(inputId)
			}}
			className={cn(
				"cursor-pointer rounded-sm hover:bg-sky-100 focus-visible:bg-sky-100 focus-visible:outline-none",
				className
			)}
		>
			{value.trim() || fallback}
		</span>
	)
}

export function PageFrame({
	children,
	margin,
}: {
	children: React.ReactNode
	/** Shown down the left margin, e.g. the parties' marginal signatures. */
	margin?: React.ReactNode
}) {
	return (
		<div
			id="legal-template-print-area"
			className="relative min-h-264 w-204 shrink-0 bg-white px-24 py-24 font-serif text-[11pt] leading-snug text-black shadow-lg"
		>
			{margin ? <div className="absolute top-24 bottom-24 left-2 w-20">{margin}</div> : null}
			{children}
		</div>
	)
}

export type MarginSigner = { role: string; key: string }

/**
 * Signature lines turned to run up the left margin, first signer at the bottom — where each
 * party signs every page of an instrument affecting land.
 */
export function MarginSignatures({ signers }: { signers: MarginSigner[] }) {
	const columns = marginColumns(signers)
	const perColumn = columns[0]?.length ?? 0
	// The margin is 864px tall (the page's 1056px minus top and bottom padding).
	const slotPx = perColumn <= 5 ? 160 : Math.floor(864 / perColumn)
	return (
		<div className="flex h-full gap-1">
			{columns.map((column, columnIndex) => (
				<div key={columnIndex} className="flex flex-1 flex-col-reverse">
					{column.map(signer => (
						<div key={signer.key} className="relative shrink-0" style={{ height: slotPx }}>
							<div
								className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-90 text-center text-[8pt] leading-tight"
								style={{ width: slotPx - 16 }}
							>
								<div className="mt-5 border-b border-black" />
								<div>{signer.role}</div>
							</div>
						</div>
					))}
				</div>
			))}
		</div>
	)
}

export function SignatureBlock({
	name,
	inputId,
	role,
}: {
	name: string
	inputId: string
	role: string
}) {
	return (
		<div className="text-center">
			<div className="mx-auto mt-10 w-64 border-b border-black" />
			<div className="mt-1 text-[10pt] font-bold">
				<Blank value={name.toUpperCase()} inputId={inputId} fallback="____________________" />
			</div>
			<div className="text-[10pt]">{role}</div>
		</div>
	)
}

export function TextField({
	id,
	label,
	value,
	onChange,
	placeholder,
	inputMode,
	onBlur,
	multiline = false,
}: {
	id: string
	label: string
	value: string
	onChange: (value: string) => void
	placeholder?: string
	inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"]
	onBlur?: (value: string) => void
	multiline?: boolean
}) {
	const inputRef = React.useRef<HTMLInputElement>(null)
	const pendingCaret = React.useRef<number | null>(null)

	// Number fields get commas inserted as they are typed, which would otherwise throw the caret
	// to the end. Put it back after the same number of digits it followed before the reformat.
	React.useLayoutEffect(() => {
		const input = inputRef.current
		const digitsBeforeCaret = pendingCaret.current
		pendingCaret.current = null
		if (!input || digitsBeforeCaret === null || document.activeElement !== input) return
		let position = 0
		for (let seen = 0; position < value.length && seen < digitsBeforeCaret; position++) {
			if (/[\d.]/.test(value[position]!)) seen++
		}
		input.setSelectionRange(position, position)
	}, [value])

	return (
		<div className="space-y-1.5">
			<Label htmlFor={id} className="text-xs font-medium">
				{label}
			</Label>
			{multiline ? (
				<Textarea
					id={id}
					value={value}
					onChange={e => onChange(e.target.value)}
					placeholder={placeholder}
					className="min-h-28 text-sm"
				/>
			) : (
				<Input
					ref={inputRef}
					id={id}
					value={value}
					onChange={e => {
						if (inputMode === "decimal") {
							const beforeCaret = e.target.value.slice(0, e.target.selectionStart ?? undefined)
							pendingCaret.current = beforeCaret.replace(/[^\d.]/g, "").length
						}
						onChange(e.target.value)
					}}
					onBlur={onBlur ? e => onBlur(e.target.value) : undefined}
					inputMode={inputMode}
					placeholder={placeholder}
					className="h-8 text-sm"
				/>
			)}
		</div>
	)
}

/**
 * Date the deed is signed, written as "18th day of August, 2026". Pick it from the calendar,
 * fill in today with one click, or type it.
 */
export function DeedDateField({
	id,
	label,
	value,
	onChange,
}: {
	id: string
	label: string
	value: string
	onChange: (value: string) => void
}) {
	const [open, setOpen] = React.useState(false)
	const selected = parseDeedDate(value)

	return (
		<div className="space-y-1.5">
			<Label htmlFor={id} className="text-xs font-medium">
				{label}
			</Label>
			<div className="flex gap-1.5">
				<div className="relative min-w-0 flex-1">
					<Input
						id={id}
						value={value}
						onChange={e => onChange(e.target.value)}
						placeholder="18th day of August, 2026"
						className={cn("h-8 text-sm", value && "pr-7")}
					/>
					{value ? (
						<button
							type="button"
							onClick={() => onChange("")}
							aria-label="Clear date"
							title="Clear date"
							className="text-muted-foreground hover:text-foreground absolute top-1/2 right-1.5 flex size-5 -translate-y-1/2 items-center justify-center rounded text-sm"
						>
							×
						</button>
					) : null}
				</div>
				<Popover open={open} onOpenChange={setOpen}>
					<PopoverTrigger
						render={
							<Button
								type="button"
								variant="outline"
								size="sm"
								className="h-8 w-8 shrink-0 p-0"
								aria-label="Pick date from calendar"
							/>
						}
					>
						<HugeiconsIcon icon={Calendar03Icon} strokeWidth={2} className="size-4" />
					</PopoverTrigger>
					<PopoverContent align="end" className="w-auto p-0">
						<Calendar
							mode="single"
							selected={selected}
							defaultMonth={selected}
							onSelect={date => {
								if (!date) return
								onChange(formatDeedDate(date))
								setOpen(false)
							}}
							className="rounded-md p-2"
						/>
					</PopoverContent>
				</Popover>
				<Button
					type="button"
					variant="outline"
					size="sm"
					className="h-8 shrink-0 px-2 text-xs"
					onClick={() => onChange(formatDeedDate(new Date()))}
				>
					Today
				</Button>
			</div>
		</div>
	)
}

export function SelectField({
	id,
	label,
	value,
	onChange,
	options,
	allowOther = false,
}: {
	id: string
	label: string
	value: string
	onChange: (value: string) => void
	options: string[]
	/** Adds an "Other (specify)" choice that reveals a free-text input. */
	allowOther?: boolean
}) {
	const isOther = allowOther && !options.includes(value)
	const selected = isOther ? OTHER_OPTION : value
	return (
		<div className="space-y-1.5">
			<Label htmlFor={id} className="text-xs font-medium">
				{label}
			</Label>
			<Select
				value={selected}
				onValueChange={next => onChange(next === OTHER_OPTION ? "" : (next ?? ""))}
			>
				<SelectTrigger id={id} className="h-8 w-full text-sm">
					<SelectValue>
						{isOther ? "Other (specify)" : value ? capitalize(value) : "Select…"}
					</SelectValue>
				</SelectTrigger>
				<SelectContent>
					{options.map(option => (
						<SelectItem key={option} value={option}>
							{capitalize(option)}
						</SelectItem>
					))}
					{allowOther ? <SelectItem value={OTHER_OPTION}>Other (specify)</SelectItem> : null}
				</SelectContent>
			</Select>
			{isOther ? (
				<Input
					value={value}
					onChange={e => onChange(e.target.value)}
					placeholder={`Specify ${label.toLowerCase()}`}
					aria-label={`${label} (specify)`}
					className="h-8 text-sm"
				/>
			) : null}
		</div>
	)
}

export function NotarizationTypeField({
	id,
	value,
	onChange,
}: {
	id: string
	value: NotarizationType
	onChange: (value: string) => void
}) {
	return (
		<div className="space-y-1.5">
			<div className="text-xs font-medium">Notarization Type</div>
			<div role="group" aria-label="Notarization type" className="grid grid-cols-2 gap-2">
				{NOTARIZATION_TYPES.map(option => {
					const isActive = value === option.value
					return (
						<button
							key={option.value}
							// The active choice carries the id so clicking the venue in the preview lands here.
							id={isActive ? id : undefined}
							type="button"
							aria-pressed={isActive}
							onClick={() => onChange(option.value)}
							className={cn(
								"flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors",
								"focus-visible:ring-primary focus-visible:ring-2 focus-visible:outline-none",
								isActive
									? "border-primary bg-primary text-primary-foreground"
									: "bg-card hover:border-primary/40"
							)}
						>
							<span className="text-sm font-semibold">{option.short}</span>
							<span
								className={cn(
									"text-[0.6875rem] leading-tight",
									isActive ? "text-primary-foreground/80" : "text-muted-foreground"
								)}
							>
								{option.long}
							</span>
						</button>
					)
				})}
			</div>
		</div>
	)
}

/** Where the deed was signed, after "at", for REN (the facility) or IEN (a stated place). */
export function NotarialVenue({
	type,
	place,
	typeInputId,
	placeInputId,
	withFacility = true,
}: {
	type: NotarizationType
	place: string
	typeInputId: string
	placeInputId: string
	/** Whether an IEN place ends with ", through <facility>, an Electronic Notarial Facility". */
	withFacility?: boolean
}) {
	if (type === "ren") {
		return (
			<>
				<Blank value={ENF_NAME} inputId={typeInputId} className="font-bold" />, {ENF_DESCRIPTION}
			</>
		)
	}
	const namesCountry = /\bphilippines\.?$/i.test(place.trim())
	return (
		<>
			<Blank
				value={place.trim().replace(/\.$/, "")}
				inputId={placeInputId}
				className="font-bold underline"
			/>
			{namesCountry ? "" : ", Philippines"}
			{withFacility ? `, ${ENF_SUFFIX}` : null}
		</>
	)
}

export function SectionHeader({
	title,
	onAdd,
	addLabel,
}: {
	title: string
	onAdd?: () => void
	addLabel?: string
}) {
	return (
		<div className="flex items-center justify-between gap-2">
			<div className="font-semibold">{title}</div>
			{onAdd ? (
				<Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={onAdd}>
					+ {addLabel}
				</Button>
			) : null}
		</div>
	)
}

export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
	return (
		<Button
			type="button"
			variant="ghost"
			size="sm"
			className="text-muted-foreground hover:text-destructive h-6 px-2 text-xs"
			onClick={onClick}
			aria-label={label}
		>
			Remove
		</Button>
	)
}

export type PartyFieldSpec<Party> = {
	key: keyof Party & string
	label: string
	options?: string[]
	allowOther?: boolean
	/** Shown only when this returns true for the party (e.g. spouse name for married parties). */
	visible?: (party: Party) => boolean
}

/** A repeatable list of people (sellers, buyers …), each with the same fields. */
export function PartyListEditor<Party extends Record<string, string>>({
	role,
	parties,
	fields,
	fieldId,
	onChange,
	onAdd,
	onRemove,
}: {
	role: string
	parties: Party[]
	fields: Array<PartyFieldSpec<Party>>
	fieldId: (index: number, key: keyof Party & string) => string
	onChange: (index: number, key: keyof Party & string, value: string) => void
	onAdd: () => void
	onRemove: (index: number) => void
}) {
	return (
		<div className="space-y-3">
			<SectionHeader title={`${role}s`} onAdd={onAdd} addLabel={`Add ${role.toLowerCase()}`} />
			{parties.map((party, index) => (
				<div key={index} className="space-y-3 rounded-lg border p-3">
					<div className="flex items-center justify-between">
						<div className="text-xs font-semibold">
							{role} {index + 1}
						</div>
						{parties.length > 1 ? (
							<RemoveButton
								label={`Remove ${role.toLowerCase()} ${index + 1}`}
								onClick={() => onRemove(index)}
							/>
						) : null}
					</div>
					{fields
						.filter(field => !field.visible || field.visible(party))
						.map(field =>
							field.options ? (
								<SelectField
									key={field.key}
									id={fieldId(index, field.key)}
									label={field.label}
									value={party[field.key] ?? ""}
									onChange={value => onChange(index, field.key, value)}
									options={field.options}
									allowOther={field.allowOther}
								/>
							) : (
								<TextField
									key={field.key}
									id={fieldId(index, field.key)}
									label={field.label}
									value={party[field.key] ?? ""}
									onChange={value => onChange(index, field.key, value)}
								/>
							)
						)}
				</div>
			))}
		</div>
	)
}

export function WitnessListEditor({
	witnesses,
	fieldId,
	onChange,
	onAdd,
	onRemove,
}: {
	witnesses: string[]
	fieldId: (index: number) => string
	onChange: (index: number, value: string) => void
	onAdd: () => void
	onRemove: (index: number) => void
}) {
	return (
		<div className="space-y-3">
			<SectionHeader title="Witnesses" onAdd={onAdd} addLabel="Add witness" />
			{witnesses.map((witness, index) => (
				<div key={index} className="flex items-end gap-2">
					<div className="flex-1">
						<TextField
							id={fieldId(index)}
							label={`Witness ${index + 1} Name`}
							value={witness}
							onChange={value => onChange(index, value)}
						/>
					</div>
					<RemoveButton label={`Remove witness ${index + 1}`} onClick={() => onRemove(index)} />
				</div>
			))}
		</div>
	)
}

/**
 * Draft state persisted to localStorage on every change — or, when the editor was opened from
 * a saved document, that document's contents, kept apart from the working draft.
 */
export function useDeedDraft<Data extends object>(
	draftKey: string,
	restore: (saved: unknown) => Data,
	initial: Data
) {
	const openedDocument = useOpenedDocumentJson()
	const isSavedDocumentOpen = useIsSavedDocumentOpen()
	const [data, setData] = React.useState<Data>(() => {
		if (typeof window !== "undefined") {
			try {
				const saved = openedDocument ?? localStorage.getItem(draftKey)
				if (saved) return restore(JSON.parse(saved))
			} catch {
				/* ignore */
			}
		}
		return initial
	})
	const [saved, setSaved] = React.useState(false)
	useReportDocumentData(data)

	const update = (change: (prev: Data) => Data) => {
		setData(prev => {
			const updated = change(prev)
			if (typeof window !== "undefined" && !isSavedDocumentOpen) {
				localStorage.setItem(draftKey, JSON.stringify(updated))
			}
			return updated
		})
	}

	const save = () => {
		if (typeof window !== "undefined") {
			localStorage.setItem(draftKey, JSON.stringify(data))
		}
		setSaved(true)
		setTimeout(() => setSaved(false), 2000)
	}

	return { data, update, save, saved }
}

/** Toolbar, scrolling form column, and scaled document preview shared by the deed editors. */
export function DeedEditorLayout({
	onBack,
	onSave,
	saved,
	onExport,
	form,
	preview,
}: {
	onBack: () => void
	onSave: () => void
	saved: boolean
	onExport: () => Promise<void>
	form: React.ReactNode
	preview: React.ReactNode
}) {
	const [exporting, setExporting] = React.useState(false)

	const handleExport = async () => {
		setExporting(true)
		try {
			await onExport()
		} finally {
			setExporting(false)
		}
	}

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center gap-3">
				<Button variant="outline" size="sm" onClick={onBack}>
					← Templates
				</Button>
				<SavedDocumentStatus />
				<div className="flex-1" />
				<SavedDocumentClearButton />
				<WorkingDraftOnly>
					<Button variant="outline" size="sm" onClick={onSave}>
						{saved ? "Saved ✓" : "Save Draft"}
					</Button>
				</WorkingDraftOnly>
				<SavedDocumentSaveButtons />
				<Button size="sm" onClick={handleExport} disabled={exporting}>
					{exporting ? "Generating PDF…" : "Export PDF"}
				</Button>
			</div>

			<div className="flex min-w-0 flex-col gap-4 lg:h-[calc(100vh-140px)] lg:flex-row lg:gap-6">
				<div className="w-full shrink-0 space-y-4 lg:w-80 lg:overflow-y-auto lg:pr-2">{form}</div>

				<div className="flex-1 overflow-y-auto border-l">
					<p className="text-muted-foreground px-4 pt-2 text-xs">
						Click any filled-in part of the document to jump to its field.
					</p>
					<div
						className="inline-block origin-top-left bg-gray-100 p-4"
						style={{ transform: "scale(0.68)", transformOrigin: "top left", marginRight: "-32%" }}
					>
						{preview}
					</div>
				</div>
			</div>
		</div>
	)
}
