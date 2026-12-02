"use client"

import * as React from "react"

import {
	PRESIGNED_PDF_NOTICE,
	validateNotarialFeeRemarks,
	type Appointment,
	type AppointmentBookedDocumentType,
} from "@repo/contracts"

import { DocumentInstrumentSelect } from "@/core/components/document-instrument-select"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import {
	FeeRemarksField,
	ZERO_PLATFORM_FEE_HELPER,
} from "@/features/appointments/components/external-paid-quote-statement"
import {
	ensureMeetingDocumentPdf,
	MEETING_DOCUMENT_ACCEPT,
	MEETING_DOCUMENT_HINT,
	validateMeetingDocumentSourceFile,
} from "@/features/appointments/lib/convert-file-to-pdf"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"
import { isPdfByContent, pdfFileHasPriorSignature } from "@/features/appointments/lib/presigned-pdf"
import { validateMeetingDocumentFile } from "@/features/appointments/lib/upload-appointment-file"
import {
	DOCUMENT_INSTRUMENT_OPTIONS,
	DOCUMENT_INSTRUMENT_OTHER_VALUE,
	isDocumentInstrumentSelectionValid,
	resolveDocumentInstrumentTitle,
} from "@/features/legal-templates/lib/document-instrument-options"
import {
	consumePendingNotarialFeeRemarks,
	peekPendingNotarialFeeRemarks,
} from "@/features/registry/lib/renotarization-handoff"

function formatPhp(amount: number): string {
	return `₱${Math.floor(amount).toLocaleString("en-PH")}`
}

function parseFeePhpInput(raw: string): number | null {
	const trimmed = raw.trim().replace(/,/g, "")
	if (!trimmed) return null
	const n = Number.parseInt(trimmed, 10)
	if (!Number.isFinite(n) || n < 0) return null
	return n
}

interface UploadDocumentModalProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	isSubmitting: boolean
	/** When true, ENP must enter an editable notarization fee (PHP). */
	isEnp?: boolean
	/** Consultation meetings: simple attach — no notarization fee or act label. */
	consultationMode?: boolean
	/** Suggested default fee in PHP when the ENP opens the modal. */
	defaultFeePhp?: number
	/** Booked ENP service type section this upload belongs to. */
	bookedDocumentType?: AppointmentBookedDocumentType
	/** Set on the appointment before the session (booking). */
	notarizationType: Appointment["notarizationType"]
	onSubmit: (payload: {
		file: File
		documentName: string
		documentType: string
		enpDocumentTypeId?: string
		feePhp?: number
		feeRemarks?: string
	}) => void | Promise<void>
}

export function UploadDocumentModal({
	open,
	onOpenChange,
	isSubmitting,
	isEnp = false,
	consultationMode = false,
	defaultFeePhp,
	bookedDocumentType,
	notarizationType,
	onSubmit,
}: UploadDocumentModalProps) {
	const [file, setFile] = React.useState<File | null>(null)
	const [documentName, setDocumentName] = React.useState("")
	const [instrumentSelected, setInstrumentSelected] = React.useState("")
	const [instrumentCustomTitle, setInstrumentCustomTitle] = React.useState("")
	const [fees, setFees] = React.useState("")
	const [feeRemarks, setFeeRemarks] = React.useState("")
	const [feesError, setFeesError] = React.useState<string | null>(null)
	const [fileError, setFileError] = React.useState<string | null>(null)
	const [formError, setFormError] = React.useState<string | null>(null)
	const [isConverting, setIsConverting] = React.useState(false)
	const [convertedFrom, setConvertedFrom] = React.useState<string | null>(null)
	const [hasPriorSignature, setHasPriorSignature] = React.useState(false)
	const inputRef = React.useRef<HTMLInputElement>(null)
	const convertGenRef = React.useRef(0)

	function resetForm() {
		convertGenRef.current += 1
		setFile(null)
		setDocumentName("")
		setInstrumentSelected("")
		setInstrumentCustomTitle("")
		setFees("")
		setFeeRemarks("")
		setFeesError(null)
		setFileError(null)
		setFormError(null)
		setIsConverting(false)
		setConvertedFrom(null)
		setHasPriorSignature(false)
	}

	React.useEffect(() => {
		if (!open) resetForm()
	}, [open])

	const suggestedFeePhp = bookedDocumentType?.pricePhpSnapshot ?? defaultFeePhp ?? undefined
	const bookedFeePhp =
		bookedDocumentType && bookedDocumentType.pricePhpSnapshot > 0
			? Math.floor(bookedDocumentType.pricePhpSnapshot)
			: null

	React.useEffect(() => {
		if (!open || !isEnp || !bookedDocumentType?.name) return
		const match = DOCUMENT_INSTRUMENT_OPTIONS.find(
			option => option.value === bookedDocumentType.name
		)
		if (match) {
			setInstrumentSelected(match.value)
			setInstrumentCustomTitle("")
			return
		}
		setInstrumentSelected(DOCUMENT_INSTRUMENT_OTHER_VALUE)
		setInstrumentCustomTitle(bookedDocumentType.name)
	}, [open, isEnp, bookedDocumentType?.name])

	React.useEffect(() => {
		if (!open || !isEnp) return
		if (suggestedFeePhp !== null && suggestedFeePhp !== undefined && suggestedFeePhp > 0) {
			setFees(String(Math.floor(suggestedFeePhp)))
		}
	}, [open, isEnp, suggestedFeePhp])

	React.useEffect(() => {
		if (!open || !isEnp || consultationMode) return
		const pending = peekPendingNotarialFeeRemarks()
		if (!pending) return
		setFeeRemarks(pending)
		consumePendingNotarialFeeRemarks()
	}, [open, isEnp, consultationMode])

	async function applyFile(next: File | null) {
		const gen = ++convertGenRef.current
		setFileError(null)
		setConvertedFrom(null)
		setHasPriorSignature(false)
		if (!next) {
			setFile(null)
			setIsConverting(false)
			return
		}
		const sourceErr = validateMeetingDocumentSourceFile(next)
		if (sourceErr) {
			setFileError(sourceErr)
			setFile(null)
			setIsConverting(false)
			return
		}

		const needsConvert =
			!(next.type.toLowerCase() === "application/pdf" || /\.pdf$/i.test(next.name)) &&
			!(await isPdfByContent(next))
		if (gen !== convertGenRef.current) return
		setIsConverting(needsConvert)
		try {
			const pdf = await ensureMeetingDocumentPdf(next)
			const priorSignature = !needsConvert && (await pdfFileHasPriorSignature(pdf))
			if (gen !== convertGenRef.current) return
			const err = validateMeetingDocumentFile(pdf)
			if (err) {
				setFileError(err)
				setFile(null)
				return
			}
			setFile(pdf)
			setHasPriorSignature(priorSignature)
			if (needsConvert) setConvertedFrom(next.name)
			if (!isEnp && !documentName.trim()) {
				const base = next.name.replace(/\.(pdf|docx|jpe?g|png)$/i, "")
				setDocumentName(base)
			}
		} catch (e) {
			if (gen !== convertGenRef.current) return
			setFileError(e instanceof Error ? e.message : "Could not convert file to PDF.")
			setFile(null)
		} finally {
			if (gen === convertGenRef.current) setIsConverting(false)
		}
	}

	function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
		void applyFile(e.target.files?.[0] ?? null)
	}

	function handleDrop(e: React.DragEvent) {
		e.preventDefault()
		void applyFile(e.dataTransfer.files?.[0] ?? null)
	}

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		setFormError(null)
		setFeesError(null)
		if (!file) {
			setFileError("Select a document file to upload.")
			return
		}
		const name = isEnp
			? resolveDocumentInstrumentTitle(instrumentSelected, instrumentCustomTitle)
			: documentName.trim()
		if (!name) {
			setFormError(isEnp ? "Select a document type." : "Enter a document name.")
			return
		}
		let feePhp: number | undefined
		if (isEnp && !consultationMode) {
			const parsed = parseFeePhpInput(fees)
			if (parsed === null) {
				setFeesError(
					"Enter the notarization fee in PHP (zero or greater). This is required for the notarial book."
				)
				return
			}
			const remarksIssue = validateNotarialFeeRemarks({ feeRemarks })
			if (remarksIssue) {
				setFeesError(remarksIssue)
				return
			}
			feePhp = parsed
		} else if (isEnp && consultationMode) {
			feePhp = 0
		}

		await onSubmit({
			file,
			documentName: name,
			documentType: name,
			enpDocumentTypeId: bookedDocumentType?.id,
			feePhp,
			...(feePhp !== undefined && feeRemarks.trim() ? { feeRemarks: feeRemarks.trim() } : {}),
		})
	}

	const requireFee = isEnp && !consultationMode
	const parsedFee = parseFeePhpInput(fees)
	const feePhpValid =
		!requireFee || (parsedFee !== null && !validateNotarialFeeRemarks({ feeRemarks }))
	const nameValid = isEnp
		? isDocumentInstrumentSelectionValid(instrumentSelected, instrumentCustomTitle)
		: documentName.trim().length > 0
	const canSubmit =
		Boolean(file) && nameValid && feePhpValid && !fileError && !isSubmitting && !isConverting

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="max-w-lg">
				<DialogHeader>
					<DialogTitle>
						{bookedDocumentType ? `Upload — ${bookedDocumentType.name}` : "Upload document"}
					</DialogTitle>
					<DialogDescription>
						{consultationMode
							? "Add a document for this consultation. You and the other participant can view and download it in Docs."
							: bookedDocumentType && bookedFeePhp !== null
								? `Add a document for ${bookedDocumentType.name} (booked at ${formatPhp(bookedFeePhp)}).`
								: "Add an instrument for this session. Participants will see it in the Docs panel."}{" "}
						{consultationMode
							? null
							: `Notarization for this session: ${NOTARIZATION_TYPE_LABELS[notarizationType]}.`}
					</DialogDescription>
				</DialogHeader>

				<form className="space-y-4" onSubmit={e => void handleSubmit(e)}>
					<div className="space-y-1.5">
						<Label>Document file</Label>
						<div
							role="button"
							tabIndex={0}
							onKeyDown={e => {
								if (e.key === "Enter" || e.key === " ") inputRef.current?.click()
							}}
							onClick={() => {
								if (!isConverting && !isSubmitting) inputRef.current?.click()
							}}
							onDragOver={e => e.preventDefault()}
							onDrop={handleDrop}
							className={cn(
								"border-border hover:bg-muted/40 flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors",
								file && "border-primary/40 bg-muted/30",
								(isConverting || isSubmitting) && "pointer-events-none opacity-70"
							)}
						>
							{isConverting ? (
								<>
									<Spinner className="size-5" />
									<p className="mt-2 text-sm font-medium">Converting to PDF…</p>
									<p className="text-muted-foreground mt-1 text-xs">
										This runs on your device before upload.
									</p>
								</>
							) : (
								<>
									<p className="text-sm font-medium">
										{file ? file.name : "Click or drag a file here"}
									</p>
									<p className="text-muted-foreground mt-1 text-xs">{MEETING_DOCUMENT_HINT}</p>
									{convertedFrom ? (
										<p className="text-muted-foreground mt-2 text-xs">
											Converted from {convertedFrom} on your device.
										</p>
									) : null}
									{file ? (
										<p className="text-muted-foreground mt-2 text-xs">
											{(file.size / (1024 * 1024)).toFixed(2)} MB
										</p>
									) : null}
								</>
							)}
						</div>
						<input
							ref={inputRef}
							type="file"
							accept={MEETING_DOCUMENT_ACCEPT}
							className="sr-only"
							onChange={handleFileInputChange}
						/>
						{fileError ? (
							<p className="text-destructive text-xs" role="alert">
								{fileError}
							</p>
						) : null}
						{hasPriorSignature && file && !fileError ? (
							<p className="text-muted-foreground text-xs" role="status">
								{PRESIGNED_PDF_NOTICE}
							</p>
						) : null}
					</div>

					{isEnp ? (
						<DocumentInstrumentSelect
							id="meeting-doc-instrument"
							selected={instrumentSelected}
							customTitle={instrumentCustomTitle}
							onSelectedChange={value => {
								setInstrumentSelected(value)
								if (value !== DOCUMENT_INSTRUMENT_OTHER_VALUE) {
									setInstrumentCustomTitle("")
								}
							}}
							onCustomTitleChange={setInstrumentCustomTitle}
						/>
					) : (
						<div className="space-y-1.5">
							<Label htmlFor="meeting-doc-name">Document name</Label>
							<Input
								id="meeting-doc-name"
								placeholder="e.g. Deed of Sale"
								value={documentName}
								onChange={e => setDocumentName(e.target.value)}
								autoComplete="off"
							/>
						</div>
					)}

					{!isEnp && !consultationMode && bookedDocumentType && bookedFeePhp !== null ? (
						<div className="space-y-1.5">
							<Label>Notarization fee (PHP)</Label>
							<p className="text-sm font-medium">{formatPhp(bookedFeePhp)}</p>
							<p className="text-muted-foreground text-xs">
								Based on the notary&apos;s price for this document type at booking.
							</p>
						</div>
					) : null}

					{requireFee ? (
						<div className="space-y-1.5">
							<Label htmlFor="meeting-doc-fees">
								Notarization fee (PHP) <span className="text-destructive">*</span>
							</Label>
							<Input
								id="meeting-doc-fees"
								type="number"
								step="1"
								min={0}
								inputMode="numeric"
								placeholder="e.g. 500"
								value={fees}
								onChange={e => {
									setFees(e.target.value)
									setFeesError(null)
								}}
								aria-invalid={feesError ? true : undefined}
							/>
							<FeeRemarksField
								id="meeting-doc-fee-remarks"
								value={feeRemarks}
								onChange={setFeeRemarks}
								required
								disabled={isSubmitting}
							/>
							{feesError ? (
								<p className="text-destructive text-xs" role="alert">
									{feesError}
								</p>
							) : (
								<p className="text-muted-foreground text-xs">
									{parsedFee === 0
										? ZERO_PLATFORM_FEE_HELPER
										: "Choose a rate or reason for the notarial book."}
								</p>
							)}
						</div>
					) : null}

					{formError ? (
						<p className="text-destructive text-xs" role="alert">
							{formError}
						</p>
					) : null}

					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => onOpenChange(false)}
							disabled={isSubmitting}
						>
							Cancel
						</Button>
						<Button type="submit" disabled={!canSubmit}>
							{isSubmitting ? (
								<>
									<Spinner className="size-4" />
									Uploading…
								</>
							) : (
								"Upload"
							)}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
