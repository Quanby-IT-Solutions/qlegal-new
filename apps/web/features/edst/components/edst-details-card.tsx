"use client"

import * as React from "react"
import { Copy01Icon, ViewIcon } from "@hugeicons/core-free-icons"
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
import { cn } from "@/core/lib/utils"
import {
	DocumentPreviewWithKycDialog,
	DocumentPreviewWithKycPanel,
} from "@/features/appointments/components/meeting/document-preview-with-kyc-dialog"
import {
	useEdstDocumentsQuery,
	useUpdateEdstDocumentMutation,
	type EdstDocumentsSource,
} from "@/features/edst/api/edst.hooks"
import { edstReceiptIsSaved } from "@/features/edst/lib/edst-session-start-gate"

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
	onShowPreview,
}: {
	source: EdstDocumentsSource
	ownerId: string
	doc: AppointmentEdstDocument
	label: string
	editable: boolean
	onShowPreview: () => void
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
	const saved = edstReceiptIsSaved(doc)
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
	const multiStamp = doc.edstCount > 1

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
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div className="min-w-0 flex-1">
					<p className="truncate text-sm font-medium" title={label}>
						{label}
					</p>
					<p className="text-muted-foreground text-xs">
						{doc.edstCount} stamp{doc.edstCount === 1 ? "" : "s"} attached
						{doc.documentType ? ` · ${doc.documentType}` : ""}
					</p>
				</div>
				<div className="flex shrink-0 flex-wrap items-center gap-2">
					<Badge variant={saved ? "default" : "outline"}>{saved ? "Saved" : "Needs details"}</Badge>
					<Button type="button" variant="outline" size="sm" onClick={onShowPreview}>
						<HugeiconsIcon icon={ViewIcon} className="size-4" />
						Show preview
					</Button>
				</div>
			</div>

			{multiStamp ? (
				<p className="text-muted-foreground text-xs">
					{doc.edstCount} stamps on this document share one BIR receipt. Amount paid is the total for
					all stamps — enter the receipt once, not per stamp.
				</p>
			) : null}

			<div className="grid gap-4 sm:grid-cols-2">
				<div className="space-y-2 sm:col-span-2">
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

				<div className="space-y-2">
					<Label htmlFor={`${idPrefix}-amount`}>Amount paid (PHP)</Label>
					<Input id={`${idPrefix}-amount`} readOnly value={amountDisplay} />
					{multiStamp ? (
						<p className="text-muted-foreground text-xs">Total for all {doc.edstCount} stamps.</p>
					) : null}
				</div>
				<div className="space-y-2">
					<Label htmlFor={`${idPrefix}-atc`}>ATC code</Label>
					<Input id={`${idPrefix}-atc`} readOnly value={atcDisplay} />
				</div>
				<div className="space-y-2 sm:col-span-2">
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

function EdstDocumentsPreviewSection({
	documents,
	selectedId,
	onSelect,
	focusToken,
}: {
	documents: { doc: AppointmentEdstDocument; label: string }[]
	selectedId: string
	onSelect: (fileObjectId: string) => void
	/** Incremented when a receipt form asks to jump to this preview. */
	focusToken: number
}) {
	const previewRef = React.useRef<HTMLElement>(null)
	const [fullPreviewOpen, setFullPreviewOpen] = React.useState(false)
	const selected = documents.find(d => d.doc.fileObjectId === selectedId) ?? documents[0]
	const multi = documents.length > 1

	React.useEffect(() => {
		if (focusToken <= 0) return
		const node = previewRef.current
		if (!node || typeof node.scrollIntoView !== "function") return
		node.scrollIntoView({ behavior: "smooth", block: "start" })
	}, [focusToken])

	if (!selected) return null

	return (
		<section ref={previewRef} className="space-y-3 border-t pt-4" id="edst-document-previews">
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div className="space-y-1">
					<p className="text-sm font-medium">Document previews</p>
					<p className="text-muted-foreground text-xs">
						{multi
							? "All receipts are above. Switch documents here when you need to verify contents."
							: "Receipt fields are above. Open the PDF here when you need to verify contents."}
					</p>
				</div>
				<Button type="button" variant="outline" size="sm" onClick={() => setFullPreviewOpen(true)}>
					Open full preview
				</Button>
			</div>

			{multi ? (
				<div className="flex flex-wrap gap-2" role="tablist" aria-label="Stamped documents">
					{documents.map(({ doc, label }) => {
						const active = doc.fileObjectId === selected.doc.fileObjectId
						return (
							<button
								key={doc.fileObjectId}
								type="button"
								role="tab"
								aria-selected={active}
								onClick={() => onSelect(doc.fileObjectId)}
								className={cn(
									"max-w-56 truncate rounded-md border px-3 py-1.5 text-left text-xs transition-colors",
									active
										? "border-primary bg-primary/5 text-foreground font-medium"
										: "border-border text-muted-foreground hover:bg-muted/50"
								)}
								title={label}
							>
								{label}
							</button>
						)
					})}
				</div>
			) : null}

			<div className="h-[min(55vh,36rem)] overflow-hidden rounded-lg border">
				<DocumentPreviewWithKycPanel
					key={selected.doc.fileObjectId}
					fileObjectId={selected.doc.fileObjectId}
					displayName={selected.label}
					viewerHash="#view=FitH"
					className="h-full min-h-[min(55vh,36rem)]"
				/>
			</div>

			<DocumentPreviewWithKycDialog
				open={fullPreviewOpen}
				onOpenChange={setFullPreviewOpen}
				fileObjectId={selected.doc.fileObjectId}
				displayName={selected.label}
				description="Review the stamped document while entering BIR eDST receipt details."
				viewerHash="#view=FitH"
			/>
		</section>
	)
}

/** ENP or assigned secretary enters BIR eDST receipt details after the client pays; printed on the certificate. */
export function EdstDetailsCard({
	source,
	id,
	collapseWhenSaved = false,
}: {
	source: EdstDocumentsSource
	id: string
	/**
	 * IEN session: after receipts are saved, show a compact summary so plot / send-links
	 * stay primary. Expand to edit BIR corrections.
	 */
	collapseWhenSaved?: boolean
}) {
	const edstQ = useEdstDocumentsQuery(source, id)
	const documents = edstQ.data?.documents ?? []
	const allSaved = documents.length > 0 && documents.every(edstReceiptIsSaved)
	const [expanded, setExpanded] = React.useState(!collapseWhenSaved)
	const [selectedPreviewId, setSelectedPreviewId] = React.useState("")
	const [previewFocusToken, setPreviewFocusToken] = React.useState(0)
	const showCompact = collapseWhenSaved && allSaved && !expanded

	const labeledDocuments = React.useMemo(
		() => documents.map((doc, index) => ({ doc, label: documentLabel(doc, index) })),
		[documents]
	)

	React.useEffect(() => {
		if (!collapseWhenSaved) {
			setExpanded(true)
			return
		}
		if (!allSaved) setExpanded(true)
	}, [allSaved, collapseWhenSaved])

	React.useEffect(() => {
		if (!labeledDocuments.length) {
			setSelectedPreviewId("")
			return
		}
		if (!labeledDocuments.some(d => d.doc.fileObjectId === selectedPreviewId)) {
			setSelectedPreviewId(labeledDocuments[0]!.doc.fileObjectId)
		}
	}, [labeledDocuments, selectedPreviewId])

	function showDocumentPreview(fileObjectId: string) {
		setSelectedPreviewId(fileObjectId)
		setPreviewFocusToken(token => token + 1)
	}

	if (!documents.length) return null

	const editable = edstQ.data?.editable ?? false
	const missing = documents.filter(doc => !edstReceiptIsSaved(doc)).length

	if (showCompact) {
		return (
			<Card>
				<CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
					<div className="space-y-1.5">
						<CardTitle>eDST details</CardTitle>
						<CardDescription>
							Receipts are saved. Continue plotting and sending signing links — expand only if BIR
							details need a correction.
						</CardDescription>
					</div>
					<div className="flex flex-wrap items-center gap-2">
						<Badge variant="default">Saved</Badge>
						{editable ? (
							<Button type="button" variant="outline" size="sm" onClick={() => setExpanded(true)}>
								Edit eDST details
							</Button>
						) : null}
					</div>
				</CardHeader>
				<CardContent className="space-y-2">
					{documents.map((doc, index) => {
						const label = documentLabel(doc, index)
						const paid = toManilaParts(doc.paidAt)
						const amountPhp =
							typeof doc.amountPhp === "number" && Number.isFinite(doc.amountPhp)
								? doc.amountPhp
								: null
						return (
							<div
								key={doc.fileObjectId}
								className="text-muted-foreground flex flex-wrap items-baseline justify-between gap-2 rounded-md border px-3 py-2 text-xs"
							>
								<span className="text-foreground truncate font-medium" title={label}>
									{label}
								</span>
								<span className="font-mono">
									{[
										amountPhp !== null && amountPhp > 0 ? formatPhp(amountPhp) : null,
										doc.transactionNo?.trim() || null,
										formatCertificatePaidAt(paid.date, paid.time),
										doc.atcCode?.trim().toUpperCase() || null,
									]
										.filter(Boolean)
										.join(" · ")}
								</span>
							</div>
						)
					})}
				</CardContent>
			</Card>
		)
	}

	return (
		<Card>
			<CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
				<div className="space-y-1.5">
					<CardTitle>eDST details</CardTitle>
					<CardDescription>
						{editable
							? "Enter one BIR eDST receipt per stamped document before signing (multiple stamps on the same file share that receipt). These print in the eDST PAID box of the notarial certificate."
							: "BIR eDST receipt details printed on the notarial certificate."}
						{editable && missing > 0
							? ` ${missing} document${missing === 1 ? "" : "s"} still need${missing === 1 ? "s" : ""} details.`
							: ""}
					</CardDescription>
				</div>
				{collapseWhenSaved && allSaved && editable ? (
					<Button type="button" variant="ghost" size="sm" onClick={() => setExpanded(false)}>
						Collapse
					</Button>
				) : null}
			</CardHeader>
			<CardContent className="space-y-6">
				<section className="space-y-3" aria-label="eDST receipts">
					{labeledDocuments.length > 1 ? (
						<p className="text-muted-foreground text-xs">
							{labeledDocuments.length} stamped documents — finish every receipt below, then use
							document previews when you need to verify a file.
						</p>
					) : null}
					{labeledDocuments.map(({ doc, label }) => (
						<EdstReceiptForm
							key={`${doc.fileObjectId}:${doc.transactionNo ?? ""}:${doc.paidAt ?? ""}:${doc.amountPhp ?? ""}:${doc.atcCode ?? ""}:${doc.entryNumber ?? ""}:${doc.entryNumberLocked}`}
							source={source}
							ownerId={id}
							doc={doc}
							label={label}
							editable={editable}
							onShowPreview={() => showDocumentPreview(doc.fileObjectId)}
						/>
					))}
				</section>

				{selectedPreviewId ? (
					<EdstDocumentsPreviewSection
						documents={labeledDocuments}
						selectedId={selectedPreviewId}
						onSelect={setSelectedPreviewId}
						focusToken={previewFocusToken}
					/>
				) : null}
			</CardContent>
		</Card>
	)
}
