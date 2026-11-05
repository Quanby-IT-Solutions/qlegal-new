"use client"

import * as React from "react"
import { Copy01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { EDST_HEADER, type AppointmentEdstDocument } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { DateTimePicker } from "@/core/components/ui/date-time-picker"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { isFutureManilaDateTime, manilaTodayKey } from "@/core/lib/manila-date-bounds"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useEdstDocumentsQuery,
	useUpdateEdstDocumentMutation,
	type EdstDocumentsSource,
} from "@/features/edst/api/edst.hooks"

/** BIR portal times are Philippine time; the certificate prints them as UTC+8. */
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

function toManilaParts(iso: string | null): { date: string; time: string } {
	if (!iso) return { date: "", time: "" }
	const shifted = new Date(new Date(iso).getTime() + MANILA_OFFSET_MS).toISOString()
	return { date: shifted.slice(0, 10), time: shifted.slice(11, 16) }
}

/** `18.Aug.2026 09.10`, matching the certificate's eDST box. */
function formatCertificatePaidAt(date: string, time: string): string {
	if (!date || !time) return "—"
	const [year, month, day] = date.split("-")
	return `${day}.${MONTHS[Number(month) - 1]}.${year} ${time.replace(":", ".")}`
}

function formatPhp(amount: number): string {
	return `PHP ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function documentLabel(doc: AppointmentEdstDocument, index: number): string {
	return doc.displayName?.trim() || doc.documentType?.trim() || `Document ${index + 1}`
}

function EdstReceiptForm({
	source,
	ownerId,
	doc,
	label,
	editable,
}: {
	source: EdstDocumentsSource
	ownerId: string
	doc: AppointmentEdstDocument
	label: string
	editable: boolean
}) {
	const updateMut = useUpdateEdstDocumentMutation(source)
	const initialPaidAt = toManilaParts(doc.paidAt)
	const [transactionNo, setTransactionNo] = React.useState(doc.transactionNo ?? "")
	const [paidAt, setPaidAt] = React.useState(initialPaidAt)

	const amountPhp =
		typeof doc.amountPhp === "number" && Number.isFinite(doc.amountPhp) ? doc.amountPhp : null
	const atc = doc.atcCode?.trim().toUpperCase() ?? ""
	const amountDisplay = amountPhp !== null && amountPhp > 0 ? String(amountPhp) : "—"
	const atcDisplay = /^[A-Z0-9]{1,16}$/.test(atc) ? atc : "—"
	const saved = Boolean(doc.transactionNo && doc.paidAt && doc.atcCode)
	const entryNumber = doc.entryNumber?.trim() ?? ""
	const paidAtInFuture = isFutureManilaDateTime(paidAt.date, paidAt.time)
	const canSave =
		editable &&
		transactionNo.trim().length > 0 &&
		Boolean(paidAt.date && paidAt.time) &&
		!paidAtInFuture &&
		amountPhp !== null &&
		amountPhp > 0 &&
		atcDisplay !== "—"
	const idPrefix = `edst-${doc.fileObjectId}`

	async function copyEntryNumber() {
		if (!entryNumber) return
		try {
			await navigator.clipboard.writeText(entryNumber)
			toast.success("Entry no. copied.")
		} catch {
			toast.error("Could not copy the entry number.")
		}
	}

	async function save() {
		if (!canSave || amountPhp === null) return
		try {
			const savedDoc = await updateMut.mutateAsync({
				id: ownerId,
				fileObjectId: doc.fileObjectId,
				transactionNo: transactionNo.trim(),
				paidAt: `${paidAt.date}T${paidAt.time}:00+08:00`,
				amountPhp,
				atcCode: atc,
			})
			toast.success(
				savedDoc.entryNumber
					? `eDST details saved for ${label}. Entry no. ${savedDoc.entryNumber}.`
					: `eDST details saved for ${label}.`
			)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not save eDST details."))
		}
	}

	return (
		<div className="space-y-4 rounded-lg border p-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="min-w-0">
					<p className="truncate text-sm font-medium" title={label}>
						{label}
					</p>
					<p className="text-muted-foreground text-xs">
						{doc.edstCount} stamp{doc.edstCount === 1 ? "" : "s"} attached
						{doc.documentType ? ` · ${doc.documentType}` : ""}
					</p>
				</div>
				<Badge variant={saved ? "default" : "outline"}>{saved ? "Saved" : "Needs details"}</Badge>
			</div>

			<div className="space-y-2">
				<Label htmlFor={`${idPrefix}-entry`}>Entry no.</Label>
				<div className="flex gap-2">
					<Input
						id={`${idPrefix}-entry`}
						readOnly
						value={entryNumber || "—"}
						className="font-mono"
					/>
					<Button
						type="button"
						variant="outline"
						size="icon"
						aria-label="Copy entry number"
						disabled={!entryNumber}
						onClick={() => void copyEntryNumber()}
					>
						<HugeiconsIcon icon={Copy01Icon} className="size-4" />
					</Button>
				</div>
				<p className="text-muted-foreground text-xs">
					{doc.entryNumberLocked
						? editable
							? "Locked for this document. Saving again keeps this entry number."
							: "Locked for this document."
						: editable
							? "Next entry in your notarial book. Locks when you save eDST details."
							: "Next entry in your notarial book."}
				</p>
			</div>

			<div className="grid gap-4 sm:grid-cols-2">
				<div className="space-y-2">
					<Label htmlFor={`${idPrefix}-amount`}>Amount paid (PHP)</Label>
					<Input id={`${idPrefix}-amount`} readOnly value={amountDisplay} />
				</div>
				<div className="space-y-2">
					<Label htmlFor={`${idPrefix}-atc`}>ATC code</Label>
					<Input id={`${idPrefix}-atc`} readOnly value={atcDisplay} />
				</div>
				<div className="space-y-2">
					<Label htmlFor={`${idPrefix}-txn`}>eDST transaction no.</Label>
					<Input
						id={`${idPrefix}-txn`}
						placeholder="25-0000184-0000417"
						value={transactionNo}
						onChange={e => setTransactionNo(e.target.value)}
						maxLength={64}
						disabled={!editable}
					/>
				</div>
				<div className="sm:col-span-2">
					<DateTimePicker
						id={`${idPrefix}-paid-at`}
						date={paidAt.date}
						time={paidAt.time}
						onChange={setPaidAt}
						maxDate={manilaTodayKey()}
						dateLabel="BIR payment date"
						timeLabel="Payment time (PHT)"
						disabled={!editable}
					/>
					{editable && paidAtInFuture ? (
						<p className="text-destructive mt-1.5 text-sm" role="alert">
							The payment date and time can&apos;t be in the future.
						</p>
					) : null}
				</div>
			</div>

			<div className="bg-muted/40 grid gap-1 rounded-md border border-dashed p-3 font-mono text-xs">
				<p className="font-semibold tracking-wide">{EDST_HEADER}</p>
				<p>{amountPhp !== null && amountPhp > 0 ? formatPhp(amountPhp) : "—"}</p>
				<p>{transactionNo.trim() || "—"}</p>
				<p>{formatCertificatePaidAt(paidAt.date, paidAt.time)}</p>
				<p>{atcDisplay}</p>
				<p>{doc.documentType || label}</p>
			</div>

			{editable ? (
				<div className="flex justify-end">
					<Button
						type="button"
						onClick={() => void save()}
						disabled={!canSave || updateMut.isPending}
					>
						{updateMut.isPending
							? "Saving..."
							: saved
								? "Update eDST details"
								: "Save eDST details"}
					</Button>
				</div>
			) : null}
		</div>
	)
}

/** ENP or assigned secretary enters BIR eDST receipt details after the client pays; printed on the certificate. */
export function EdstDetailsCard({ source, id }: { source: EdstDocumentsSource; id: string }) {
	const edstQ = useEdstDocumentsQuery(source, id)
	const documents = edstQ.data?.documents ?? []
	if (!documents.length) return null

	const editable = edstQ.data?.editable ?? false
	const missing = documents.filter(doc => !doc.transactionNo || !doc.paidAt).length

	return (
		<Card>
			<CardHeader>
				<CardTitle>eDST details</CardTitle>
				<CardDescription>
					{editable
						? "Enter the BIR eDST receipt for each stamped document before signing. These print in the eDST PAID box of the notarial certificate."
						: "BIR eDST receipt details printed on the notarial certificate."}
					{editable && missing > 0
						? ` ${missing} document${missing === 1 ? "" : "s"} still need${missing === 1 ? "s" : ""} details.`
						: ""}
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				{documents.map((doc, index) => (
					<EdstReceiptForm
						key={`${doc.fileObjectId}:${doc.transactionNo ?? ""}:${doc.paidAt ?? ""}:${doc.amountPhp ?? ""}:${doc.atcCode ?? ""}:${doc.entryNumber ?? ""}:${doc.entryNumberLocked}`}
						source={source}
						ownerId={id}
						doc={doc}
						label={documentLabel(doc, index)}
						editable={editable}
					/>
				))}
			</CardContent>
		</Card>
	)
}
