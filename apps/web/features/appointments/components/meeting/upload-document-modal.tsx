"use client"

import * as React from "react"

import {
	TOKEN_PHP_PER_TOKEN,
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
	ensureMeetingDocumentPdf,
	MEETING_DOCUMENT_ACCEPT,
	MEETING_DOCUMENT_HINT,
	validateMeetingDocumentSourceFile,
} from "@/features/appointments/lib/convert-file-to-pdf"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"
import { validateMeetingDocumentFile } from "@/features/appointments/lib/upload-appointment-file"
import {
	DOCUMENT_INSTRUMENT_OPTIONS,
	DOCUMENT_INSTRUMENT_OTHER_VALUE,
	isDocumentInstrumentSelectionValid,
	resolveDocumentInstrumentTitle,
} from "@/features/legal-templates/lib/document-instrument-options"
import { formatTokensLabel, tokensRequiredFromPhp } from "@/features/tokens/lib/token-display"

function parseFeeTokensInput(raw: string): number | null {
	const trimmed = raw.trim().replace(/,/g, "")
	if (!trimmed) return null
	const n = Number.parseInt(trimmed, 10)
	if (!Number.isFinite(n) || n <= 0) return null
	return n
}

interface UploadDocumentModalProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	isSubmitting: boolean
	/** When true, ENP must enter an editable notarization fee (tokens). */
	isEnp?: boolean
	/** Suggested default fee in PHP when the ENP opens the modal (converted to tokens in UI). */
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
	}) => void | Promise<void>
}

export function UploadDocumentModal({
	open,
	onOpenChange,
	isSubmitting,
	isEnp = false,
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
	const [feesError, setFeesError] = React.useState<string | null>(null)
	const [fileError, setFileError] = React.useState<string | null>(null)
	const [formError, setFormError] = React.useState<string | null>(null)
	const [isConverting, setIsConverting] = React.useState(false)
	const [convertedFrom, setConvertedFrom] = React.useState<string | null>(null)
	const inputRef = React.useRef<HTMLInputElement>(null)
	const convertGenRef = React.useRef(0)

	function resetForm() {
		convertGenRef.current += 1
		setFile(null)
		setDocumentName("")
		setInstrumentSelected("")
		setInstrumentCustomTitle("")
		setFees("")
		setFeesError(null)
		setFileError(null)
		setFormError(null)
		setIsConverting(false)
		setConvertedFrom(null)
	}

	React.useEffect(() => {
		if (!open) resetForm()
	}, [open])

	const suggestedFeePhp = bookedDocumentType?.pricePhpSnapshot ?? defaultFeePhp ?? undefined
	const bookedTokens =
		bookedDocumentType && bookedDocumentType.pricePhpSnapshot > 0
			? tokensRequiredFromPhp(bookedDocumentType.pricePhpSnapshot)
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
			setFees(String(tokensRequiredFromPhp(suggestedFeePhp)))
		}
	}, [open, isEnp, suggestedFeePhp])

	async function applyFile(next: File | null) {
		const gen = ++convertGenRef.current
		setFileError(null)
		setConvertedFrom(null)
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

		const needsConvert = !(
			next.type.toLowerCase() === "application/pdf" || /\.pdf$/i.test(next.name)
		)
		setIsConverting(needsConvert)
		try {
			const pdf = await ensureMeetingDocumentPdf(next)
			if (gen !== convertGenRef.current) return
			const err = validateMeetingDocumentFile(pdf)
			if (err) {
				setFileError(err)
				setFile(null)
				return
			}
			setFile(pdf)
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
		if (isEnp) {
			const tokens = parseFeeTokensInput(fees)
			if (tokens === null) {
				setFeesError(
					"Enter the notarization fee in tokens (greater than zero). This is required for the notarial book."
				)
				return
			}
			feePhp = tokens * TOKEN_PHP_PER_TOKEN
		}

		await onSubmit({
			file,
			documentName: name,
			documentType: name,
			enpDocumentTypeId: bookedDocumentType?.id,
			feePhp,
		})
	}

	const feeTokensValid = !isEnp || parseFeeTokensInput(fees) !== null
	const nameValid = isEnp
		? isDocumentInstrumentSelectionValid(instrumentSelected, instrumentCustomTitle)
		: documentName.trim().length > 0
	const canSubmit =
		Boolean(file) && nameValid && feeTokensValid && !fileError && !isSubmitting && !isConverting

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-w-lg">
				<DialogHeader>
					<DialogTitle>
						{bookedDocumentType ? `Upload — ${bookedDocumentType.name}` : "Upload document"}
					</DialogTitle>
					<DialogDescription>
						{bookedDocumentType && bookedTokens !== null
							? `Add a document for ${bookedDocumentType.name} (booked at ${formatTokensLabel(bookedTokens)}).`
							: "Add an instrument for this session. Participants will see it in the Docs panel."}{" "}
						Notarization for this session: {NOTARIZATION_TYPE_LABELS[notarizationType]}.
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
					</div>

					{isEnp ? (
						<DocumentInstrumentSelect
							id="meeting-doc-instrument"
							selected={instrumentSelected}
							customTitle={instrumentCustomTitle}
							onSelectedChange={setInstrumentSelected}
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

					{!isEnp && bookedDocumentType && bookedTokens !== null ? (
						<div className="space-y-1.5">
							<Label>Notarization fee (tokens)</Label>
							<p className="text-sm font-medium">{formatTokensLabel(bookedTokens)}</p>
							<p className="text-muted-foreground text-xs">
								Based on the notary&apos;s price for this document type at booking.
							</p>
						</div>
					) : null}

					{isEnp ? (
						<div className="space-y-1.5">
							<Label htmlFor="meeting-doc-fees">
								Notarization fee (tokens) <span className="text-destructive">*</span>
							</Label>
							<Input
								id="meeting-doc-fees"
								type="number"
								step="1"
								min={1}
								inputMode="numeric"
								placeholder="e.g. 2"
								value={fees}
								onChange={e => {
									setFees(e.target.value)
									setFeesError(null)
								}}
								aria-invalid={feesError ? true : undefined}
								aria-describedby={feesError ? "meeting-doc-fees-error" : undefined}
							/>
							{feesError ? (
								<p id="meeting-doc-fees-error" className="text-destructive text-xs" role="alert">
									{feesError}
								</p>
							) : (
								<p className="text-muted-foreground text-xs">
									{bookedDocumentType
										? "Pre-filled from the booked type price — you can change it for this document."
										: suggestedFeePhp !== null &&
											  suggestedFeePhp !== undefined &&
											  suggestedFeePhp > 0
											? "Pre-filled from your directory base fee — you can change it for this document."
											: "Enter the fee for this instrument. It is recorded for the notarial book."}
								</p>
							)}
						</div>
					) : null}

					{formError ? (
						<p className="text-destructive text-xs" role="alert">
							{formError}
						</p>
					) : null}

					<DialogFooter className="gap-2 sm:gap-0">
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
