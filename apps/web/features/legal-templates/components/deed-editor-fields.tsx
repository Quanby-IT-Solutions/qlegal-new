"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import {
	ArrowDown01Icon,
	ArrowRight01Icon,
	BookOpen01Icon,
	Calendar03Icon,
	Cancel01Icon,
	Edit02Icon,
	Files01Icon,
	InformationCircleIcon,
	Search01Icon,
	Tick01Icon,
	UserIcon,
	Video01Icon,
} from "@hugeicons/core-free-icons"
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
import {
	runWithPdfCapture,
	setPendingTemplatePdf,
} from "@/features/legal-templates/lib/template-pdf-handoff"
import { bookAppointmentHref } from "@/features/notary-directory/lib/book-appointment-tabs"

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
	required = false,
}: {
	id: string
	label: string
	value: string
	onChange: (value: string) => void
	placeholder?: string
	inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"]
	onBlur?: (value: string) => void
	multiline?: boolean
	required?: boolean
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
				{required ? <span className="text-destructive"> *</span> : null}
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
	required = false,
}: {
	id: string
	label: string
	value: string
	onChange: (value: string) => void
	options: string[]
	/** Adds an "Other (specify)" choice that reveals a free-text input. */
	allowOther?: boolean
	required?: boolean
}) {
	const isOther = allowOther && !options.includes(value)
	const selected = isOther ? OTHER_OPTION : value
	return (
		<div className="space-y-1.5">
			<Label htmlFor={id} className="text-xs font-medium">
				{label}
				{required ? <span className="text-destructive"> *</span> : null}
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

const NOTARIZATION_TYPE_COPY: Record<
	NotarizationType,
	{ detail: string; icon: typeof Video01Icon }
> = {
	ren: { detail: "Remote Electronic Notarization (Online)", icon: Video01Icon },
	ien: { detail: "In-person Electronic Notarization", icon: UserIcon },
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
		<div className="space-y-2">
			<div className="flex items-center gap-1.5 text-sm font-semibold">
				Notarization Type
				<HugeiconsIcon icon={InformationCircleIcon} className="text-muted-foreground size-3.5" />
			</div>
			<div role="group" aria-label="Notarization type" className="grid grid-cols-2 gap-2">
				{NOTARIZATION_TYPES.map(option => {
					const isActive = value === option.value
					const copy = NOTARIZATION_TYPE_COPY[option.value]
					return (
						<button
							key={option.value}
							// The active choice carries the id so clicking the venue in the preview lands here.
							id={isActive ? id : undefined}
							type="button"
							aria-pressed={isActive}
							onClick={() => onChange(option.value)}
							className={cn(
								"flex items-start gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors",
								"focus-visible:ring-primary focus-visible:ring-2 focus-visible:outline-none",
								isActive
									? "border-primary bg-primary text-primary-foreground shadow-sm"
									: "bg-card hover:border-primary/40"
							)}
						>
							<HugeiconsIcon icon={copy.icon} className="mt-0.5 size-4 shrink-0" />
							<span>
								<span className="block text-sm font-semibold">{option.short}</span>
								<span
									className={cn(
										"block text-[0.6875rem] leading-tight",
										isActive ? "text-primary-foreground/80" : "text-muted-foreground"
									)}
								>
									{copy.detail}
								</span>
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
	required?: boolean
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
	startOpen = true,
}: {
	role: string
	parties: Party[]
	fields: Array<PartyFieldSpec<Party>>
	fieldId: (index: number, key: keyof Party & string) => string
	onChange: (index: number, key: keyof Party & string, value: string) => void
	onAdd: () => void
	onRemove: (index: number) => void
	startOpen?: boolean
}) {
	return (
		<PartyList
			role={role}
			parties={parties}
			fields={fields}
			fieldId={fieldId}
			onChange={onChange}
			onAdd={onAdd}
			onRemove={onRemove}
			startOpen={startOpen}
		/>
	)
}

function PartyList<Party extends Record<string, string>>({
	role,
	parties,
	fields,
	fieldId,
	onChange,
	onAdd,
	onRemove,
	startOpen = true,
}: {
	role: string
	parties: Party[]
	fields: Array<PartyFieldSpec<Party>>
	fieldId: (index: number, key: keyof Party & string) => string
	onChange: (index: number, key: keyof Party & string, value: string) => void
	onAdd: () => void
	onRemove: (index: number) => void
	startOpen?: boolean
}) {
	const [openIndex, setOpenIndex] = React.useState(startOpen ? 0 : -1)

	return (
		<div className="space-y-2">
			{parties.map((party, index) => {
				const open = openIndex === index
				return (
					<div key={index} className="overflow-hidden rounded-xl border">
						<div className="flex items-center bg-sky-50 dark:bg-sky-950/40">
							<button
								type="button"
								className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2.5 text-left"
								aria-expanded={open}
								onClick={() => setOpenIndex(open ? -1 : index)}
							>
								<HugeiconsIcon icon={UserIcon} className="text-primary size-4 shrink-0" />
								<span className="truncate text-sm font-semibold">
									{role} {index + 1}
								</span>
								<HugeiconsIcon
									icon={ArrowDown01Icon}
									className={cn(
										"text-muted-foreground ml-auto size-4 transition-transform",
										open && "rotate-180"
									)}
								/>
							</button>
							{parties.length > 1 ? (
								<RemoveButton
									label={`Remove ${role.toLowerCase()} ${index + 1}`}
									onClick={() => onRemove(index)}
								/>
							) : null}
						</div>
						{open ? (
							<div className="space-y-3 p-3">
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
												required={field.required}
											/>
										) : (
											<TextField
												key={field.key}
												id={fieldId(index, field.key)}
												label={field.label}
												value={party[field.key] ?? ""}
												onChange={value => onChange(index, field.key, value)}
												required={field.required}
											/>
										)
									)}
							</div>
						) : null}
					</div>
				)
			})}
			<Button
				type="button"
				variant="outline"
				className="h-9 w-full border-dashed text-xs"
				onClick={onAdd}
			>
				+ Add Another {role}
			</Button>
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

const FILL_STEPS = [
	{ label: "Fill Out Template", detail: "Provide the required details.", icon: Calendar03Icon },
	{ label: "Review Document", detail: "Check the information.", icon: Search01Icon },
	{ label: "Sign Document", detail: "Sign ahead if allowed.", icon: Edit02Icon },
	{ label: "Schedule Notarization", detail: "Choose a date and time.", icon: Calendar03Icon },
	{ label: "Meet with ENP", detail: "Complete the notarization.", icon: Video01Icon },
] as const

/** Toolbar, scrolling form column, and scaled document preview shared by the deed editors. */
export function DeedEditorLayout({
	onBack,
	onSave,
	saved,
	onExport,
	form,
	preview,
	title = "Document template",
	description = "Fill in the details. The preview updates as you type.",
	badge = "For REN / IEN",
}: {
	onBack: () => void
	onSave: () => void
	saved: boolean
	onExport: () => Promise<void>
	form: React.ReactNode
	preview: React.ReactNode
	title?: string
	description?: string
	badge?: string
}) {
	const router = useRouter()
	const [exporting, setExporting] = React.useState(false)
	const [sendingForNotarization, setSendingForNotarization] = React.useState(false)
	const [zoom, setZoom] = React.useState(0.72)
	const [reviewed, setReviewed] = React.useState(false)
	const [basisOpen, setBasisOpen] = React.useState(false)
	const previewRef = React.useRef<HTMLDivElement>(null)
	const reviewRef = React.useRef<HTMLInputElement>(null)

	const handleSendForNotarization = async () => {
		setSendingForNotarization(true)
		try {
			const file = await runWithPdfCapture(() => onExport())
			if (!file) {
				toast.error("Could not generate the PDF. Please try exporting again.")
				return
			}
			setPendingTemplatePdf(file)
			router.push("/transactions/create?from=template" as Route)
		} catch {
			toast.error("Could not prepare your document for notarization.")
		} finally {
			setSendingForNotarization(false)
		}
	}

	const handleExport = async () => {
		setExporting(true)
		try {
			await onExport()
		} finally {
			setExporting(false)
		}
	}

	const focusStep = (index: number) => {
		if (index <= 1) previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
		if (index === 2) reviewRef.current?.focus()
		if (index >= 3) {
			document.getElementById("template-next-step")?.scrollIntoView({
				behavior: "smooth",
				block: "nearest",
			})
		}
	}

	return (
		<div className="flex flex-col gap-4">
			<header className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h1 className="text-primary text-2xl font-semibold tracking-tight">
						Legal Document Templates
					</h1>
					<p className="text-muted-foreground mt-1 text-sm">
						Create, manage, and use templates for your notarial documents.
					</p>
				</div>
				<Button variant="outline" onClick={onBack}>
					← Back to Templates
				</Button>
			</header>

			<SavedDocumentStatus />

			<ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
				{FILL_STEPS.map((step, index) => {
					const current = index === 0
					return (
						<li key={step.label}>
							<button
								type="button"
								onClick={() => focusStep(index)}
								className={cn(
									"flex h-full w-full items-center gap-2 rounded-xl border px-3 py-2 text-left",
									current ? "border-primary bg-card shadow-sm" : "bg-muted/30 text-muted-foreground"
								)}
							>
								<span
									className={cn(
										"flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
										current
											? "bg-primary text-primary-foreground"
											: "bg-muted text-muted-foreground"
									)}
								>
									{index + 1}
								</span>
								<HugeiconsIcon icon={step.icon} className="size-4 shrink-0" />
								<span className="min-w-0">
									<span
										className={cn(
											"block truncate text-xs font-semibold",
											current && "text-foreground"
										)}
									>
										{step.label}
									</span>
									<span className="block truncate text-[0.65rem]">{step.detail}</span>
								</span>
							</button>
						</li>
					)
				})}
			</ol>

			<div className="grid min-h-0 items-start gap-4 xl:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)_18rem]">
				<div className="bg-card max-h-[calc(100vh-16rem)] space-y-4 overflow-y-auto rounded-2xl border p-4">
					<div className="flex items-start justify-between gap-3">
						<div className="flex min-w-0 items-start gap-2">
							<span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
								<HugeiconsIcon icon={Files01Icon} className="size-4" />
							</span>
							<div className="min-w-0">
								<div className="flex flex-wrap items-center gap-2">
									<h2 className="text-sm font-semibold">{title}</h2>
									<span className="bg-primary/10 text-primary rounded-full px-2 py-0.5 text-[0.625rem] font-medium">
										{badge}
									</span>
								</div>
								<p className="text-muted-foreground mt-1 text-xs leading-relaxed">{description}</p>
							</div>
						</div>
						<button
							type="button"
							className="text-primary shrink-0 text-xs font-medium"
							onClick={() =>
								previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
							}
						>
							View Sample PDF
						</button>
					</div>
					{form}
					<div className="flex justify-center pt-1">
						<SavedDocumentClearButton label="Clear All" />
					</div>
				</div>

				<div className="flex min-w-0 flex-col gap-3">
					<div className="bg-card flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2">
						<Button
							type="button"
							variant="outline"
							size="sm"
							aria-label="Zoom out"
							onClick={() => setZoom(value => Math.max(0.5, Number((value - 0.1).toFixed(2))))}
						>
							−
						</Button>
						<span className="text-muted-foreground min-w-12 text-center text-xs">
							{Math.round(zoom * 100)}%
						</span>
						<Button
							type="button"
							variant="outline"
							size="sm"
							aria-label="Zoom in"
							onClick={() => setZoom(value => Math.min(1.25, Number((value + 0.1).toFixed(2))))}
						>
							+
						</Button>
						<span className="text-muted-foreground ml-auto text-xs">Page 1 / 1</span>
						<Button size="sm" onClick={handleExport} disabled={exporting}>
							{exporting ? "Generating PDF…" : "Export PDF"}
						</Button>
					</div>
					<p className="text-muted-foreground px-1 text-xs">
						Click any filled-in part of the document to jump to its field.
					</p>
					<div
						ref={previewRef}
						id="template-preview"
						className="bg-muted/40 dark:bg-muted/20 max-h-[calc(100vh-22rem)] overflow-auto rounded-xl border p-4"
					>
						<div
							className="bg-muted/40 origin-top-left"
							style={{
								transform: `scale(${zoom})`,
								transformOrigin: "top left",
								marginRight: `${(1 - zoom) * -100}%`,
								marginBottom: `${(1 - zoom) * -100}%`,
							}}
						>
							{preview}
						</div>
					</div>
					<div id="template-review" className="bg-card space-y-3 rounded-xl border p-4">
						<label className="flex items-start gap-2 text-sm">
							<input
								ref={reviewRef}
								type="checkbox"
								className="mt-1"
								checked={reviewed}
								onChange={event => setReviewed(event.target.checked)}
							/>
							<span>
								I have reviewed the information and confirm that it is complete and correct.
							</span>
						</label>
						<div className="flex flex-wrap items-center gap-2">
							<Button onClick={handleExport} disabled={!reviewed || exporting} className="h-11">
								<HugeiconsIcon icon={Edit02Icon} className="size-4" />
								{exporting ? "Generating PDF…" : "Sign Document Now"}
							</Button>
							<WorkingDraftOnly>
								<Button variant="outline" className="h-11" onClick={onSave} aria-label="Save Draft">
									{saved ? "Saved ✓" : "Save as Draft"}
								</Button>
							</WorkingDraftOnly>
							<SavedDocumentSaveButtons />
						</div>
						<p className="text-muted-foreground text-xs">
							Optional — allowed for acknowledgment documents. The button downloads the filled PDF
							so it can be signed ahead.
						</p>
					</div>
				</div>

				<aside id="template-next-step" className="space-y-3">
					<section className="bg-card rounded-2xl border p-4">
						<div className="text-primary mb-2 flex items-center gap-2 text-sm font-semibold">
							<span className="bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-full text-xs">
								4
							</span>
							Next Step
						</div>
						<h3 className="text-base font-semibold">Schedule Your Notarization</h3>
						<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
							After signing the document (or if signing during the session), schedule a date and
							time to meet with an Electronic Notary Public (ENP).
						</p>
						<Button
							type="button"
							onClick={handleSendForNotarization}
							disabled={sendingForNotarization || exporting}
							className="mt-3 h-11 w-full"
						>
							<HugeiconsIcon icon={Edit02Icon} className="size-4" />
							{sendingForNotarization ? "Preparing PDF…" : "Send for notarization"}
							<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
						</Button>
						<Button
							nativeButton={false}
							variant="outline"
							render={
								<Link
									href={`${bookAppointmentHref("find-notary")}#find-enp` as Route}
									className="mt-2 h-10 w-full"
								/>
							}
							className="mt-2 h-10 w-full"
						>
							<HugeiconsIcon icon={Calendar03Icon} className="size-4" />
							Choose a specific notary
						</Button>
					</section>

					<section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
						<div className="flex items-start gap-2">
							<HugeiconsIcon icon={Tick01Icon} className="mt-0.5 size-4 text-emerald-600" />
							<div>
								<p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
									This document may be signed ahead.
								</p>
								<p className="mt-1 text-xs leading-relaxed text-emerald-800 dark:text-emerald-200">
									Documents under Acknowledgment or Affirmation/Oath may be signed in advance
									(wet-signed and scanned, or electronically signed), subject to applicable rules.
								</p>
								<Link
									href="/online-notarization-philippines"
									className="mt-2 inline-block text-xs font-medium text-emerald-800 underline dark:text-emerald-200"
								>
									Learn more about signing requirements
								</Link>
							</div>
						</div>
					</section>

					<section className="rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900 dark:bg-rose-950/40">
						<div className="flex items-start gap-2">
							<HugeiconsIcon icon={Cancel01Icon} className="mt-0.5 size-4 text-rose-600" />
							<div>
								<p className="text-sm font-semibold text-rose-900 dark:text-rose-100">
									Must be signed during notarization
								</p>
								<p className="mt-1 text-xs leading-relaxed text-rose-800 dark:text-rose-200">
									For Jurat and Signature Witnessing, the principal must sign electronically during
									the notarization session in the ENP&apos;s full view.
								</p>
								<Link
									href="/online-notarization-philippines"
									className="mt-2 inline-block text-xs font-medium text-rose-800 underline dark:text-rose-200"
								>
									View complete signing guide
								</Link>
							</div>
						</div>
					</section>

					<section className="bg-card rounded-2xl border">
						<button
							type="button"
							className="flex w-full items-center gap-2 px-4 py-3 text-left"
							aria-expanded={basisOpen}
							onClick={() => setBasisOpen(open => !open)}
						>
							<HugeiconsIcon icon={BookOpen01Icon} className="text-primary size-4" />
							<span className="flex-1 text-sm font-semibold">Legal Basis</span>
							<HugeiconsIcon
								icon={ArrowDown01Icon}
								className={cn("text-muted-foreground size-4", basisOpen && "rotate-180")}
							/>
						</button>
						{basisOpen ? (
							<p className="text-muted-foreground px-4 pb-3 text-xs">
								A.M. No. 24-10-14-SC, Rules IV, Sections 1–4
							</p>
						) : (
							<p className="text-muted-foreground px-4 pb-3 text-xs">
								A.M. No. 24-10-14-SC, Rules IV, Sections 1–4
							</p>
						)}
					</section>
				</aside>
			</div>
		</div>
	)
}
