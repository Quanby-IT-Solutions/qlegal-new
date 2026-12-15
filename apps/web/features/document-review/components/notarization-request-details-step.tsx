"use client"

import * as React from "react"

import { notarialActRequiresUnsigned, PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH } from "@repo/contracts"

import { DocumentInstrumentSelect } from "@/core/components/document-instrument-select"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { manilaNowDateTimeLocal } from "@/core/lib/manila-date-bounds"
import { cn } from "@/core/lib/utils"

import type { WizardNotarizationType } from "../lib/constants"
import {
	NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE,
	notarizationDocumentDetailsFieldErrors,
	notarizationDocumentTypeOptionsFor,
	validateNotarizationAppointment,
	type NotarizationDocumentDetails,
} from "../lib/notarization-request-details"
import {
	CLIENT_JURAT_UNSIGNED_BODY_PARAGRAPHS,
	CLIENT_JURAT_UNSIGNED_TITLE,
	JuratUnsignedReminder,
} from "./jurat-unsigned-reminder"
import { NotarialCategoryField } from "./notarial-category-field"

export interface NotarizationDetailsDocument {
	fileObjectId: string
	displayName: string | null
}

export const EMPTY_NOTARIZATION_DOCUMENT_DETAILS: NotarizationDocumentDetails = {
	purposeOfNotarization: "",
	documentTypeSelection: "",
	customDocumentType: "",
	notarizationType: "acknowledgment",
}

interface NotarizationRequestDetailsStepProps {
	documents: NotarizationDetailsDocument[]
	detailsByFile: Record<string, NotarizationDocumentDetails>
	onDocumentChange: (fileObjectId: string, value: NotarizationDocumentDetails) => void
	scheduledNotarizationAt: string
	onScheduleChange: (scheduledNotarizationAt: string) => void
	notarizationType: WizardNotarizationType
	disabled?: boolean
	/** Show field errors even before the client has typed in the field. */
	showErrors?: boolean
	/** Prefills the Copy Request letter when Certified True Copy is selected. */
	enpName?: string | null
}

/** Purpose and document type for one document (FEAT-030/031). */
export function NotarizationDocumentInfoFields({
	idPrefix,
	value,
	onChange,
	notarizationType,
	disabled = false,
	showErrors = false,
	guideKey,
	holdPurposeError = false,
	mobileFlat = false,
	hideNotarialDetails = false,
}: {
	/**
	 * Client upload: the notary picks the notarial act and document type on the quote, so
	 * only the purpose is asked here, and it is optional.
	 */
	hideNotarialDetails?: boolean
	/** Create transaction page below md: drop the document type hint. */
	mobileFlat?: boolean
	/** Guided upload: anchor prefix (`d0`) for this document's fields. */
	guideKey?: string
	/** Guided upload: keep "This field is required." hidden until the client leaves or confirms the field. */
	holdPurposeError?: boolean
	idPrefix: string
	value: NotarizationDocumentDetails
	onChange: (value: NotarizationDocumentDetails) => void
	notarizationType: WizardNotarizationType
	disabled?: boolean
	showErrors?: boolean
	enpName?: string | null
}) {
	const isMobile = useIsMobile()
	const fieldErrors = notarizationDocumentDetailsFieldErrors(value, {
		requireDocumentType: !hideNotarialDetails,
		requirePurpose: !hideNotarialDetails,
	})
	const mustBeUnsigned = hideNotarialDetails
		? false
		: notarialActRequiresUnsigned(value.notarizationType)
	const started =
		value.purposeOfNotarization.trim().length > 0 || value.documentTypeSelection.length > 0
	const showFieldErrors = showErrors || started
	const documentTypeError = showFieldErrors ? fieldErrors.documentTypeSelection : undefined
	const customDocumentTypeError = showFieldErrors ? fieldErrors.customDocumentType : undefined
	const [purposeAttempted, setPurposeAttempted] = React.useState(false)
	const purposeHeld = holdPurposeError && !showErrors && !purposeAttempted
	// Guided upload: leaving Purpose shows its error even before anything else is filled
	// (the client form now opens on Purpose, with no document type picked first).
	const purposeError =
		(showFieldErrors || (holdPurposeError && purposeAttempted)) && !purposeHeld
			? fieldErrors.purposeOfNotarization
			: undefined
	const anchor = (name: string) => (guideKey ? `${guideKey}-${name}` : undefined)
	return (
		<div className="space-y-4">
			{hideNotarialDetails ? null : (
				<>
					<NotarialCategoryField
						idPrefix={`${idPrefix}notarial`}
						value={value.notarizationType}
						onChange={nextType => onChange({ ...value, notarizationType: nextType })}
						disabled={disabled}
						guideAnchor={anchor("act")}
					/>
					<div className="space-y-1.5" data-guide-field={anchor("doc-type")}>
						<Label htmlFor={`${idPrefix}document-type`}>Select Document Type</Label>
						<p className={cn("text-muted-foreground text-xs", mobileFlat && "max-md:hidden")}>
							Select the document type that closely matches your document. If you cannot find a
							suitable match, choose &ldquo;Other&rdquo; and enter the document name.
						</p>
						<DocumentInstrumentSelect
							id={`${idPrefix}document-type`}
							label=""
							selected={value.documentTypeSelection}
							customTitle={value.customDocumentType}
							onSelectedChange={documentTypeSelection =>
								onChange({ ...value, documentTypeSelection })
							}
							onCustomTitleChange={customDocumentType => onChange({ ...value, customDocumentType })}
							disabled={disabled}
							options={notarizationDocumentTypeOptionsFor(value.documentTypeSelection)}
							otherValue={NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE}
							otherMaxLength={PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH}
							placeholder={`Select document type${value.notarizationType === "jurat" || notarizationType === "jurat" ? " (e.g. Affidavit)" : ""}`}
							otherDescription="The notary sees this name when reviewing your request."
							error={documentTypeError}
							customTitleError={customDocumentTypeError}
						/>
						{mustBeUnsigned ? (
							<JuratUnsignedReminder title={CLIENT_JURAT_UNSIGNED_TITLE}>
								{CLIENT_JURAT_UNSIGNED_BODY_PARAGRAPHS}
							</JuratUnsignedReminder>
						) : null}
					</div>
				</>
			)}
			{hideNotarialDetails ? null : (
			<div className="space-y-1.5" data-guide-field={anchor("purpose")}>
				<Label htmlFor={`${idPrefix}purpose`}>Purpose of notarization or notarial request</Label>
				{hideNotarialDetails ? (
					<p id={`${idPrefix}purpose-helper`} className="text-muted-foreground text-xs">
						Optional. Your notary can also ask you about it in the chat.
					</p>
				) : null}
				<Input
					id={`${idPrefix}purpose`}
					value={value.purposeOfNotarization}
					onChange={event => onChange({ ...value, purposeOfNotarization: event.target.value })}
					onBlur={() => setPurposeAttempted(true)}
					onKeyDown={event => {
						if (event.key === "Enter") setPurposeAttempted(true)
					}}
					disabled={disabled}
					placeholder="Why do you need this document notarized or this notarial request?"
					// iOS offers contact / address autofill on free text; it covers the form.
					autoComplete={mobileFlat && isMobile ? "off" : undefined}
					aria-invalid={purposeError ? true : undefined}
					aria-describedby={
						[`${idPrefix}purpose-helper`, purposeError ? `${idPrefix}purpose-error` : null]
							.filter(Boolean)
							.join(" ") || undefined
					}
				/>

				{purposeError ? (
					<p
						id={`${idPrefix}purpose-error`}
						className="text-destructive text-xs font-medium"
						role="alert"
					>
						{purposeError}
					</p>
				) : null}
			</div>
			)}
		</div>
	)
}

/** Mobile create transaction: fields sit on the page, not in a card. */
export const MOBILE_FLAT_CARD =
	"max-md:gap-2 max-md:overflow-visible max-md:rounded-none max-md:bg-transparent max-md:py-0 max-md:ring-0"

/** Calendar with a clock, for the mobile appointment field. */
function CalendarClockGlyph({ className }: { className?: string }) {
	return (
		<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
			<path d="M16 2v3M8 2v3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
			<path d="M3.5 9h17" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
			<rect x="3" y="4" width="18" height="17" rx="3" stroke="currentColor" strokeWidth="1.7" />
			<path
				d="M12 13v3l2 1"
				stroke="currentColor"
				strokeWidth="1.7"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	)
}

export type AppointmentTimingMode = "now" | "schedule"

/** One appointment time for the whole request. */
export function NotarizationAppointmentCard({
	scheduledNotarizationAt,
	onScheduleChange,
	disabled = false,
	showErrors = false,
	scheduleError = null,
	mobileFlat = false,
	timingMode,
	onTimingModeChange,
}: {
	/**
	 * Create transaction page below md: no card, no description or field label, and a
	 * "Select date and time" placeholder with a calendar icon on the field.
	 */
	mobileFlat?: boolean
	scheduledNotarizationAt: string
	onScheduleChange: (scheduledNotarizationAt: string) => void
	disabled?: boolean
	showErrors?: boolean
	/** Server slot conflict (e.g. CONSULTATION_SLOT_TAKEN_MESSAGE) after submit. */
	scheduleError?: string | null
	/**
	 * "Now" (default) hides the date/time picker and sends no preferred time; "Schedule" shows it.
	 * Controlled by the parent when given; otherwise kept inside the card.
	 */
	timingMode?: AppointmentTimingMode
	onTimingModeChange?: (mode: AppointmentTimingMode) => void
	/** @deprecated Taken on this day is no longer shown for notarization; kept so callers compile. */
	enpId?: string | null
	/** @deprecated No longer used. */
	inviteToken?: string | null
	/** @deprecated No longer used. */
	sessionMode?: "remote" | "in_person" | "hybrid" | null
	/** @deprecated No longer used. */
	holdMinutes?: number
}) {
	const prefilled = scheduledNotarizationAt.trim().length > 0
	const [internalTimingMode, setInternalTimingMode] = React.useState<AppointmentTimingMode>(
		prefilled ? "schedule" : "now"
	)
	const mode = timingMode ?? internalTimingMode
	const setMode = (next: AppointmentTimingMode) => {
		setInternalTimingMode(next)
		onTimingModeChange?.(next)
	}
	// A time that arrives later (URL handoff, cancelled upload restore) means Schedule.
	React.useEffect(() => {
		if (prefilled && mode === "now") setMode("schedule")
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [prefilled])
	const selectMode = (next: AppointmentTimingMode) => {
		if (next === mode) return
		if (next === "now" && scheduledNotarizationAt) onScheduleChange("")
		setMode(next)
	}
	const scheduling = mode === "schedule"
	const appointmentValidation = validateNotarizationAppointment(scheduledNotarizationAt)
	const appointmentStarted = scheduledNotarizationAt.trim().length > 0
	const validationError =
		scheduling && (showErrors || appointmentStarted) && !appointmentValidation.valid
			? appointmentValidation.errors[0]
			: undefined
	const conflictError = scheduling ? scheduleError?.trim() || undefined : undefined
	const appointmentError = conflictError ?? validationError
	return (
		<Card data-guide-field="appointment" className={cn(mobileFlat && MOBILE_FLAT_CARD)}>
			<CardHeader className={cn(mobileFlat && "max-md:px-0")}>
				<CardTitle
					className={cn(
						conflictError ? "text-destructive" : undefined,
						mobileFlat && "max-md:text-[15px] max-md:font-semibold"
					)}
				>
					Preferred notarization appointment
				</CardTitle>
				<CardDescription className={cn(mobileFlat && "max-md:hidden")}>
					One appointment for every document in this transaction.
				</CardDescription>
			</CardHeader>
			<CardContent className={cn("space-y-3", mobileFlat && "max-md:px-0")}>
				<div
					className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:gap-2"
					role="radiogroup"
					aria-label="When to notarize"
				>
					{(
						[
							{ value: "now", label: "Now" },
							{ value: "schedule", label: "Schedule" },
						] as const
					).map(option => {
						const selected = mode === option.value
						return (
							<Button
								key={option.value}
								type="button"
								role="radio"
								aria-checked={selected}
								variant={selected ? "default" : "outline"}
								size="sm"
								disabled={disabled}
								onClick={() => selectMode(option.value)}
								className="h-auto min-h-11 min-w-0 sm:h-8 sm:min-h-0 sm:min-w-28"
							>
								{option.label}
							</Button>
						)
					})}
				</div>
				{scheduling ? (
					<div className="space-y-1.5">
				<Label
					htmlFor="upload-notarization-schedule"
					className={cn(mobileFlat && "max-md:sr-only")}
				>
					Appointment time (PHT)
				</Label>
				<div className="relative">
					<Input
						id="upload-notarization-schedule"
						type="datetime-local"
						min={manilaNowDateTimeLocal()}
						value={scheduledNotarizationAt}
						onChange={event => onScheduleChange(event.target.value)}
						disabled={disabled}
						aria-invalid={appointmentError ? true : undefined}
						aria-describedby={
							[
								"upload-notarization-schedule-helper",
								appointmentError ? "upload-notarization-schedule-error" : null,
							]
								.filter(Boolean)
								.join(" ") || undefined
						}
						className={cn(
							conflictError && "border-destructive focus-visible:ring-destructive/30",
							mobileFlat &&
								"max-md:pr-10 max-md:text-left max-md:[&::-webkit-calendar-picker-indicator]:absolute max-md:[&::-webkit-calendar-picker-indicator]:inset-0 max-md:[&::-webkit-calendar-picker-indicator]:size-full max-md:[&::-webkit-calendar-picker-indicator]:opacity-0 max-md:[&::-webkit-date-and-time-value]:text-left",
							mobileFlat && !scheduledNotarizationAt && "max-md:text-transparent"
						)}
					/>
					{mobileFlat ? (
						<>
							{scheduledNotarizationAt ? null : (
								<span
									aria-hidden="true"
									className="text-muted-foreground pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-base md:hidden"
								>
									Select date and time
								</span>
							)}
							<CalendarClockGlyph className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 size-[18px] -translate-y-1/2 md:hidden" />
						</>
					) : null}
				</div>
				<p id="upload-notarization-schedule-helper" className="text-muted-foreground text-xs">
					This is the appointment time, not the date the document was signed.
				</p>
				{appointmentError ? (
					<p
						id="upload-notarization-schedule-error"
						className="text-destructive text-xs font-medium"
						role="alert"
					>
						{appointmentError}
					</p>
				) : null}
					</div>
				) : null}
			</CardContent>
		</Card>
	)
}

export function NotarizationRequestDetailsStep({
	documents,
	detailsByFile,
	onDocumentChange,
	scheduledNotarizationAt,
	onScheduleChange,
	notarizationType,
	disabled = false,
	showErrors = false,
	enpName,
}: NotarizationRequestDetailsStepProps) {
	return (
		<div className="space-y-4">
			{documents.map((document, index) => {
				const value = detailsByFile[document.fileObjectId] ?? EMPTY_NOTARIZATION_DOCUMENT_DETAILS
				const documentName = document.displayName?.trim() || `Document ${index + 1}`
				return (
					<Card key={document.fileObjectId}>
						<CardHeader>
							<CardTitle className="truncate" title={documentName}>
								{documentName}
							</CardTitle>
							<CardDescription>
								These details help the notary understand this document and are separate from the
								signing date.
							</CardDescription>
						</CardHeader>
						<CardContent>
							<NotarizationDocumentInfoFields
								idPrefix={`upload-doc-${index}-`}
								value={value}
								onChange={next => onDocumentChange(document.fileObjectId, next)}
								notarizationType={notarizationType}
								disabled={disabled}
								showErrors={showErrors}
								enpName={enpName}
							/>
						</CardContent>
					</Card>
				)
			})}
			<NotarizationAppointmentCard
				scheduledNotarizationAt={scheduledNotarizationAt}
				onScheduleChange={onScheduleChange}
				disabled={disabled}
				showErrors={showErrors}
			/>
		</div>
	)
}
