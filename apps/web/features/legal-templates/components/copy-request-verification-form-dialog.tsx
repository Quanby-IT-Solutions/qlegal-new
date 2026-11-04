"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { ENF_NAME } from "@/features/legal-templates/lib/notarial-venue"
import {
	defaultCopyRequestVerification,
	type CopyRequestVerificationData,
} from "@/features/legal-templates/types"

function blank(value: string | undefined, fallback = "_____________") {
	return value && value.trim() ? value : fallback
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

function CopyRequestVerificationPreview({ data }: { data: CopyRequestVerificationData }) {
	const b = (v: string, fb = "_____________") => blank(v, fb)
	const party = b(data.requestingPartyName, "[Name of Requesting Party]")
	const enp = b(data.enpName, "[Name of ENP]")

	return (
		<div className="min-h-264 w-full max-w-204 shrink-0 bg-white px-10 py-12 font-sans text-[10pt] leading-relaxed text-black shadow-lg sm:px-16">
			<p className="mb-6">Date of Request: {b(data.dateOfRequest, "_________________________")}</p>

			<div className="mb-4 text-center leading-snug">
				<div className="font-semibold">OFFICE OF THE ELECTRONIC NOTARY ADMINISTRATOR</div>
				<div>Supreme Court of the Philippines</div>
				<div>ens.enfaccreditation@judiciary.gov.ph</div>
			</div>

			<div className="mb-6 text-center leading-snug">
				<div className="font-semibold">QUANBY LEGAL - QUANBY SOLUTIONS INC.</div>
				<div>chrisma@quanbyit.com</div>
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
				<div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
					<div>
						Electronic Notary Public (ENP): {b(data.enpName, "____________________________")}
					</div>
					<div>Date of Notarization: {b(data.dateOfNotarization, "_______________")}</div>
					<div>
						Electronic Notarial Commission No.: {b(data.commissionNo, "________________________")}
					</div>
					<div>Document Type: {b(data.documentType, "___________________")}</div>
				</div>
				<div>Principal/s: {b(data.principals, "____________________________________________________________________________")}</div>
				<div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
					<div>
						Electronic Notarization Facility (ENF):{" "}
						{b(data.enfName, "_______________________")}
					</div>
					<div>ENB Doc Entry No.: {b(data.enbDocEntryNo, "_______________")}</div>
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

	React.useEffect(() => {
		const justOpened = open && !wasOpenRef.current
		wasOpenRef.current = open
		if (!justOpened || controlled) return
		setUncontrolled({ ...defaultCopyRequestVerification, ...initialValues })
	}, [open, controlled, initialValues])

	function setField<K extends keyof CopyRequestVerificationData>(
		key: K,
		nextValue: CopyRequestVerificationData[K]
	) {
		const next = { ...data, [key]: nextValue }
		if (controlled) onChange(next)
		else setUncontrolled(next)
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
						Complete the fields on the left. The letter preview updates as you type.
					</DialogDescription>
				</DialogHeader>

				<div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)]">
					<div className="max-h-[calc(92vh-5.5rem)] space-y-4 overflow-y-auto border-b p-4 lg:border-r lg:border-b-0">
						<p className="text-primary text-sm font-semibold">Request details</p>
						<Field
							label="Date of Request"
							id="copy-request-date"
							value={data.dateOfRequest}
							onChange={value => setField("dateOfRequest", value)}
							placeholder="e.g. 4 November 2026"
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
						<Field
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
						/>
						<Field
							label="Document Type"
							id="copy-request-doc-type"
							value={data.documentType}
							onChange={value => setField("documentType", value)}
						/>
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
						<div className="flex justify-end pt-2">
							<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
								Close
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
