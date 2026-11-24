"use client"

import * as React from "react"
import { Calendar03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format, isValid, parse } from "date-fns"
import { toast } from "sonner"

import { SignaturePad, type SignaturePadRef } from "@repo/signing-ui"

import { DocumentInstrumentSelect } from "@/core/components/document-instrument-select"
import { Button } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import {
	DOCUMENT_INSTRUMENT_OPTIONS,
	DOCUMENT_INSTRUMENT_OTHER_VALUE,
	resolveDocumentInstrumentTitle,
} from "@/features/legal-templates/lib/document-instrument-options"
import { ENF_NAME } from "@/features/legal-templates/lib/notarial-venue"
import {
	defaultCopyRequestVerification,
	type CopyRequestVerificationData,
} from "@/features/legal-templates/types"

/** Letter-friendly date shown in the Copy Request preview, e.g. "November 11, 2026". */
const LETTER_DATE_FORMAT = "MMMM d, yyyy"

function formatLetterDate(date: Date): string {
	return format(date, LETTER_DATE_FORMAT)
}

function parseLetterDate(text: string): Date | undefined {
	const trimmed = text.trim()
	if (!trimmed) return undefined
	const parsed = parse(trimmed, LETTER_DATE_FORMAT, new Date())
	return isValid(parsed) ? parsed : undefined
}

function blank(value: string | undefined, fallback = "_____________") {
	return value && value.trim() ? value : fallback
}

function documentTypeSelection(documentType: string): { selected: string; customTitle: string } {
	const trimmed = documentType.trim()
	if (!trimmed) return { selected: "", customTitle: "" }
	const listed = DOCUMENT_INSTRUMENT_OPTIONS.some(
		option => option.value === trimmed && option.value !== DOCUMENT_INSTRUMENT_OTHER_VALUE
	)
	if (listed) return { selected: trimmed, customTitle: "" }
	return { selected: DOCUMENT_INSTRUMENT_OTHER_VALUE, customTitle: trimmed }
}

function Field({
	label,
	id,
	value,
	onChange,
	placeholder,
	multiline = false,
}: {
	label: string
	id: string
	value: string
	onChange: (value: string) => void
	placeholder?: string
	multiline?: boolean
}) {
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
					className="min-h-20 text-sm"
				/>
			) : (
				<Input
					id={id}
					value={value}
					onChange={e => onChange(e.target.value)}
					placeholder={placeholder}
					className="h-8 text-sm"
				/>
			)}
		</div>
	)
}

function LetterDateField({
	label,
	id,
	value,
	onChange,
	placeholder = "November 11, 2026",
}: {
	label: string
	id: string
	value: string
	onChange: (value: string) => void
	placeholder?: string
}) {
	const [open, setOpen] = React.useState(false)
	const selected = parseLetterDate(value)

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
						placeholder={placeholder}
						className={cn("h-8 text-sm", value && "pr-7")}
					/>
					{value ? (
						<button
							type="button"
							onClick={() => onChange("")}
							aria-label={`Clear ${label}`}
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
								className="size-8 shrink-0 p-0"
								aria-label={`Pick ${label} from calendar`}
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
								onChange(formatLetterDate(date))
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
					onClick={() => onChange(formatLetterDate(new Date()))}
				>
					Today
				</Button>
			</div>
		</div>
	)
}

function PreviewValue({ children }: { children: React.ReactNode }) {
	return <span className="whitespace-nowrap">{children}</span>
}

export function CopyRequestVerificationPreview({ data }: { data: CopyRequestVerificationData }) {
	const b = (v: string, fb = "_____________") => blank(v, fb)
	const party = b(data.requestingPartyName, "[Name of Requesting Party]")
	const enp = b(data.enpName, "[Name of ENP]")

	return (
		<div className="min-h-264 w-full max-w-204 shrink-0 bg-white px-10 py-12 font-sans text-[10pt] leading-relaxed text-black shadow-lg sm:px-16">
			<p className="mb-6">
				Date of Request:{" "}
				<PreviewValue>{b(data.dateOfRequest, "_________________________")}</PreviewValue>
			</p>

			<div className="mb-4 text-center leading-snug">
				<div className="font-semibold">OFFICE OF THE ELECTRONIC NOTARY ADMINISTRATOR</div>
				<div>Supreme Court of the Philippines</div>
				<div>ens.enfaccreditation@judiciary.gov.ph</div>
			</div>

			<div className="mb-6 text-center leading-snug">
				<div className="font-semibold">QUANBY LEGAL - QUANBY SOLUTIONS INC.</div>
				{/* RON-124: CTC requests never go to an individual staff inbox; the ENP handles them. */}
				<div>www.quanbylegal.com</div>
			</div>

			<p className="mb-6 text-center font-semibold">
				Subject: Copy Request for Verification of Electronic Notarial Commission and/or Electronic
				Notarization
			</p>

			<p className="mb-4">Ladies and Gentlemen:</p>

			<p className="mb-4 text-justify">
				I/We, {party}, respectfully request verification and confirmation of the electronic
				notarization described below pursuant to A.M. No. 24-10-14-SC, or the Rules on Electronic
				Notarization:
			</p>

			<div className="mb-4 space-y-1 text-justify">
				{/* Full-width rows keep ENP name and commission number from wrapping mid-token. */}
				<div>
					Electronic Notary Public (ENP):{" "}
					<PreviewValue>{b(data.enpName, "____________________________")}</PreviewValue>
				</div>
				<div>
					Date of Notarization:{" "}
					<PreviewValue>{b(data.dateOfNotarization, "_______________")}</PreviewValue>
				</div>
				<div>
					Electronic Notarial Commission No.:{" "}
					<PreviewValue>{b(data.commissionNo, "________________________")}</PreviewValue>
				</div>
				<div>
					Document Type: <PreviewValue>{b(data.documentType, "___________________")}</PreviewValue>
				</div>
				<div>
					Principal/s:{" "}
					{b(data.principals, "____________________________________________________________________________")}
				</div>
				<div>
					Electronic Notarization Facility (ENF):{" "}
					<PreviewValue>{b(data.enfName, "_______________________")}</PreviewValue>
				</div>
				<div>
					ENB Doc Entry No.:{" "}
					<PreviewValue>{b(data.enbDocEntryNo, "_______________")}</PreviewValue>
				</div>
			</div>

			<p className="mb-2 text-justify">
				In particular, I/we respectfully request confirmation of the following:
			</p>

			<ol className="mb-4 list-decimal space-y-2 pl-6 text-justify">
				<li>
					Whether {enp} held a valid and subsisting electronic notarial commission on the date of
					the above notarization, including the validity period of such commission; and/or
				</li>
				<li>
					Whether the above-described document and electronic notarization are reflected in the
					official electronic notarial records maintained by or submitted to the proper authority.
				</li>
			</ol>

			<p className="mb-4 text-justify">
				I/We likewise respectfully request a copy of the relevant electronic notarial record,
				electronically notarized document, and/or appropriate certification or record confirming the
				ENP&apos;s commission, as may be available and subject to applicable rules and procedures.
			</p>

			<p className="mb-4 text-justify">
				This request is being made for{" "}
				{b(
					data.purpose,
					"[briefly state purpose, e.g., verification, due diligence, legal proceeding, transaction, records purposes]"
				)}
				. The requested information is necessary for, and will be used solely in connection with,
				such purpose, pursuant to an applicable lawful basis under the Data Privacy Act, except as
				otherwise required by law.
			</p>

			<p className="mb-4 text-justify">
				Attached are copies of{" "}
				{b(
					data.attachments,
					"[the document sought to be verified / valid identification / proof of authority / other supporting documents]"
				)}{" "}
				for reference.
			</p>

			<p className="mb-8 text-justify">
				Should additional information or documentation be required to process this request, please
				advise me/us accordingly. Thank you.
			</p>

			<p className="mb-6">Very truly yours,</p>

			{data.signature?.imageDataUrl ? (
				// eslint-disable-next-line @next/next/no-img-element -- data URL from the signature pad
				<img
					src={data.signature.imageDataUrl}
					alt="Signature of the requesting party"
					className="mb-1 h-16 w-auto object-contain"
				/>
			) : null}
			<div className="space-y-1">
				<div className="font-semibold uppercase">
					{b(data.requestingPartyName, "[NAME OF REQUESTING PARTY]")}
				</div>
				<div>{b(data.address, "[Address]")}</div>
				<div>{b(data.email, "[Email Address]")}</div>
				<div>{b(data.contactNumber, "[Contact Number]")}</div>
			</div>
		</div>
	)
}

export function CopyRequestVerificationFormDialog({
	open,
	onOpenChange,
	/** Seed values when the dialog opens (e.g. locked ENP from booking). */
	initialValues,
	/** Keep edits across close/reopen when the parent owns the draft. */
	value,
	onChange,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	initialValues?: Partial<CopyRequestVerificationData>
	value?: CopyRequestVerificationData
	onChange?: (next: CopyRequestVerificationData) => void
}) {
	const controlled = value !== undefined && onChange !== undefined
	const [uncontrolled, setUncontrolled] = React.useState<CopyRequestVerificationData>({
		...defaultCopyRequestVerification,
		...initialValues,
	})
	const data = controlled ? value : uncontrolled
	const wasOpenRef = React.useRef(false)
	const [instrumentSelected, setInstrumentSelected] = React.useState("")
	const [instrumentCustom, setInstrumentCustom] = React.useState("")

	React.useEffect(() => {
		const justOpened = open && !wasOpenRef.current
		wasOpenRef.current = open
		if (!justOpened) return
		const seeded = controlled
			? (value ?? defaultCopyRequestVerification)
			: { ...defaultCopyRequestVerification, ...initialValues }
		if (!controlled) setUncontrolled(seeded)
		const next = documentTypeSelection(seeded.documentType)
		setInstrumentSelected(next.selected)
		setInstrumentCustom(next.customTitle)
	}, [open, controlled, initialValues, value])

	function setField<K extends keyof CopyRequestVerificationData>(
		key: K,
		nextValue: CopyRequestVerificationData[K]
	) {
		const next = { ...data, [key]: nextValue }
		if (controlled) onChange(next)
		else setUncontrolled(next)
	}

	const signaturePadRef = React.useRef<SignaturePadRef>(null)

	const [padHasSignature, setPadHasSignature] = React.useState(false)

	/** RON-127: place the pad's finished signature on the letter. */
	function applySignature() {
		const pad = signaturePadRef.current
		const imageDataUrl = pad?.getSignatureData()
		const signatureType = pad?.getSignatureType()
		if (!imageDataUrl || !signatureType) {
			toast.error("Draw, type or upload your signature first.")
			return
		}
		setField("signature", { imageDataUrl, signatureType })
		setPadHasSignature(false)
	}

	function saveAndClose() {
		toast.success(
			data.signature ? "Copy Request saved and signed." : "Copy Request saved. Sign it before submitting."
		)
		onOpenChange(false)
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				className="z-[60] flex max-h-[92vh] w-full max-w-[min(100vw-1.5rem,90rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(100vw-2rem,90rem)]"
				overlayClassName="z-[60]"
				showCloseButton
			>
				<DialogHeader className="shrink-0 border-b px-6 py-4 pr-12 text-left">
					<DialogTitle>Fill out Copy Request</DialogTitle>
					<DialogDescription>
						Complete the fields on the left. The letter preview updates as you type. Your changes
						are saved automatically for this document.
					</DialogDescription>
				</DialogHeader>

				<div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)]">
					<div className="max-h-[calc(92vh-5.5rem)] space-y-4 overflow-y-auto border-b p-4 lg:border-r lg:border-b-0">
						<p className="text-primary text-sm font-semibold">Request details</p>
						<p className="text-muted-foreground -mt-2 text-xs leading-relaxed">
							Edits apply as you type. Use Save when you are done so you know this letter is kept
							with the document.
						</p>
						<LetterDateField
							label="Date of Request"
							id="copy-request-date"
							value={data.dateOfRequest}
							onChange={value => setField("dateOfRequest", value)}
						/>
						<Field
							label="Name of Requesting Party"
							id="copy-request-party"
							value={data.requestingPartyName}
							onChange={value => setField("requestingPartyName", value)}
						/>
						<Field
							label="Electronic Notary Public (ENP)"
							id="copy-request-enp"
							value={data.enpName}
							onChange={value => setField("enpName", value)}
						/>
						<LetterDateField
							label="Date of Notarization"
							id="copy-request-notarization-date"
							value={data.dateOfNotarization}
							onChange={value => setField("dateOfNotarization", value)}
						/>
						<Field
							label="Electronic Notarial Commission No."
							id="copy-request-commission"
							value={data.commissionNo}
							onChange={value => setField("commissionNo", value)}
							placeholder="e.g. NPN-2026-00013"
						/>
						<div className="space-y-1.5">
							<DocumentInstrumentSelect
								id="copy-request-doc-type"
								label="Document Type"
								selected={instrumentSelected}
								customTitle={instrumentCustom}
								onSelectedChange={selected => {
									setInstrumentSelected(selected)
									if (selected === DOCUMENT_INSTRUMENT_OTHER_VALUE) {
										setField(
											"documentType",
											resolveDocumentInstrumentTitle(selected, instrumentCustom)
										)
										return
									}
									setInstrumentCustom("")
									setField("documentType", selected)
								}}
								onCustomTitleChange={customTitle => {
									setInstrumentCustom(customTitle)
									setInstrumentSelected(DOCUMENT_INSTRUMENT_OTHER_VALUE)
									setField(
										"documentType",
										resolveDocumentInstrumentTitle(DOCUMENT_INSTRUMENT_OTHER_VALUE, customTitle)
									)
								}}
								options={DOCUMENT_INSTRUMENT_OPTIONS}
								otherValue={DOCUMENT_INSTRUMENT_OTHER_VALUE}
								placeholder="Select document type"
								otherDescription="The name as it should appear on the Copy Request letter."
							/>
						</div>
						<Field
							label="Principal/s"
							id="copy-request-principals"
							value={data.principals}
							onChange={value => setField("principals", value)}
							multiline
						/>
						<Field
							label="Electronic Notarization Facility (ENF)"
							id="copy-request-enf"
							value={data.enfName}
							onChange={value => setField("enfName", value)}
							placeholder={`e.g. ${ENF_NAME}`}
						/>
						<Field
							label="ENB Doc Entry No."
							id="copy-request-enb-entry"
							value={data.enbDocEntryNo}
							onChange={value => setField("enbDocEntryNo", value)}
							placeholder="e.g. 62 - 23 - 11 - 2026"
						/>
						<Field
							label="Purpose of request"
							id="copy-request-purpose"
							value={data.purpose}
							onChange={value => setField("purpose", value)}
							placeholder="verification, due diligence, legal proceeding…"
							multiline
						/>
						<Field
							label="Attachments described"
							id="copy-request-attachments"
							value={data.attachments}
							onChange={value => setField("attachments", value)}
							placeholder="document sought to be verified / valid ID / proof of authority…"
							multiline
						/>
						<p className="text-primary pt-1 text-sm font-semibold">Signatory</p>
						<Field
							label="Address"
							id="copy-request-address"
							value={data.address}
							onChange={value => setField("address", value)}
							multiline
						/>
						<Field
							label="Email Address"
							id="copy-request-email"
							value={data.email}
							onChange={value => setField("email", value)}
						/>
						<Field
							label="Contact Number"
							id="copy-request-contact"
							value={data.contactNumber}
							onChange={value => setField("contactNumber", value)}
						/>
						<p className="text-primary pt-1 text-sm font-semibold">E-signature</p>
						<p className="text-muted-foreground -mt-2 text-xs leading-relaxed">
							Sign as the requesting party. Your signature is placed on the letter and submitted
							with your request.
						</p>
						{data.signature ? (
							<div className="flex items-center justify-between gap-2 rounded-md border p-2">
								{/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
								<img
									src={data.signature.imageDataUrl}
									alt="Your signature"
									className="h-12 w-auto object-contain"
								/>
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() => setField("signature", null)}
								>
									Sign again
								</Button>
							</div>
						) : (
							<div className="space-y-2">
								<SignaturePad ref={signaturePadRef} onSignatureChange={setPadHasSignature} />
								<Button
									type="button"
									size="sm"
									onClick={applySignature}
									disabled={!padHasSignature}
								>
									Use this signature
								</Button>
							</div>
						)}
						<div className="flex flex-wrap justify-end gap-2 pt-2">
							<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
								Close
							</Button>
							<Button type="button" onClick={saveAndClose}>
								Save
							</Button>
						</div>
					</div>

					<div className="bg-muted/40 dark:bg-muted/20 max-h-[calc(92vh-5.5rem)] overflow-auto p-4">
						<CopyRequestVerificationPreview data={data} />
					</div>
				</div>
			</DialogContent>
		</Dialog>
	)
}
