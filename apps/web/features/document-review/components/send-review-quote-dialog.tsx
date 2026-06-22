"use client"

import * as React from "react"
import { Download04FreeIcons, ViewFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { DocumentReviewRequest } from "@repo/contracts"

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
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"
import { resolveEnpNotarialActOptions } from "@/features/appointments/lib/resolve-enp-notarial-act-options"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useEnpDocumentTypesForEnpQuery } from "@/features/enp-document-types/api/enp-document-types.hooks"

import {
	useSendDocumentReviewQuoteMutation,
	type DocumentReviewRequest as ReviewRequest,
} from "../api/document-review.hooks"
import { formatSlotIso, NOTARIZATION_TYPE_OPTIONS } from "../lib/constants"
import { downloadReviewFile, openReviewFile } from "../lib/review-file-actions"

type NotarizationType = NonNullable<DocumentReviewRequest["notarizationType"]>

interface QuoteLineDraft {
	fileObjectId: string
	label: string
	notarizationType: NotarizationType
	feePhp: string
	enpDocumentTypeId: string
}

interface SendReviewQuoteDialogProps {
	request: ReviewRequest | null
	open: boolean
	onOpenChange: (open: boolean) => void
	onSent?: () => void
}

function isoToDateTime(iso: string): { date: string; time: string } | null {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return null
	const yyyy = d.getFullYear()
	const mm = String(d.getMonth() + 1).padStart(2, "0")
	const dd = String(d.getDate()).padStart(2, "0")
	const hh = String(d.getHours()).padStart(2, "0")
	const mi = String(d.getMinutes()).padStart(2, "0")
	return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${mi}` }
}

export function SendReviewQuoteDialog({
	request,
	open,
	onOpenChange,
	onSent,
}: SendReviewQuoteDialogProps) {
	const sendQuote = useSendDocumentReviewQuoteMutation()
	const profileQ = useAuthProfileMeQuery()
	const docTypesQ = useEnpDocumentTypesForEnpQuery(request?.enpId ?? null)
	const [notes, setNotes] = React.useState("")
	const [date, setDate] = React.useState("")
	const [time, setTime] = React.useState("")
	const [duration, setDuration] = React.useState("")
	const [primaryAct, setPrimaryAct] = React.useState<NotarizationType | "">("")
	const [lines, setLines] = React.useState<QuoteLineDraft[]>([])
	const [fileBusy, setFileBusy] = React.useState<{
		id: string
		action: "view" | "download"
	} | null>(null)

	const actOptions = React.useMemo(
		() => resolveEnpNotarialActOptions(profileQ.data?.directorySpecializations),
		[profileQ.data?.directorySpecializations]
	)
	const defaultAct = (actOptions[0] ?? "acknowledgment") as NotarizationType

	React.useEffect(() => {
		if (!open || !request) return
		const defaultType = docTypesQ.data?.[0]
		setLines(
			request.files.map(f => ({
				fileObjectId: f.fileObjectId,
				label: f.displayName ?? f.fileObjectId.slice(0, 8),
				notarizationType: (request.notarizationType ?? defaultAct) as NotarizationType,
				feePhp: defaultType ? String(defaultType.pricePhp) : "",
				enpDocumentTypeId: defaultType?.id ?? "",
			}))
		)
		setNotes("")
		setDuration("")
		setPrimaryAct(request.notarizationType ?? "")
		const firstSlot = request.proposedSlots[0]
		if (firstSlot) {
			const parts = isoToDateTime(firstSlot)
			if (parts) {
				setDate(parts.date)
				setTime(parts.time)
				return
			}
		}
		setDate("")
		setTime("")
	}, [open, request, docTypesQ.data, defaultAct])

	function patchLine(fileObjectId: string, patch: Partial<QuoteLineDraft>) {
		setLines(prev => prev.map(l => (l.fileObjectId === fileObjectId ? { ...l, ...patch } : l)))
	}

	function pickSlot(iso: string) {
		const parts = isoToDateTime(iso)
		if (!parts) return
		setDate(parts.date)
		setTime(parts.time)
	}

	async function handleView(fileObjectId: string) {
		setFileBusy({ id: fileObjectId, action: "view" })
		try {
			await openReviewFile(fileObjectId)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not open document")
		} finally {
			setFileBusy(null)
		}
	}

	async function handleDownload(fileObjectId: string, name: string) {
		setFileBusy({ id: fileObjectId, action: "download" })
		try {
			await downloadReviewFile(fileObjectId, name)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not download document")
		} finally {
			setFileBusy(null)
		}
	}

	function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!request || sendQuote.isPending) return

		const lineItems = []
		for (const line of lines) {
			const fee = Number.parseInt(line.feePhp, 10)
			if (!Number.isFinite(fee) || fee <= 0) {
				toast.error(`Enter a valid fee for ${line.label}`)
				return
			}
			lineItems.push({
				fileObjectId: line.fileObjectId,
				notarizationType: line.notarizationType,
				feePhp: fee,
				...(line.enpDocumentTypeId ? { enpDocumentTypeId: line.enpDocumentTypeId } : {}),
			})
		}

		const durationMinutes = Number.parseInt(duration, 10)
		const hasMeetingDate = Boolean(date && time)
		sendQuote.mutate(
			{
				id: request.id,
				...(hasMeetingDate ? { scheduledAt: new Date(`${date}T${time}:00`).toISOString() } : {}),
				...(Number.isFinite(durationMinutes) && durationMinutes > 0 ? { durationMinutes } : {}),
				...(primaryAct ? { notarizationType: primaryAct } : {}),
				notes: notes.trim() || undefined,
				lineItems,
			},
			{
				onSuccess: () => {
					toast.success("Quote sent to client")
					onOpenChange(false)
					onSent?.()
				},
				onError: err => {
					toast.error(err instanceof Error ? err.message : "Failed to send quote")
				},
			}
		)
	}

	const totalPhp = lines.reduce((sum, line) => {
		const fee = Number.parseInt(line.feePhp, 10)
		return sum + (Number.isFinite(fee) && fee > 0 ? fee : 0)
	}, 0)

	const isRen = request?.sessionMode === "remote"
	const scheduleLabel = isRen ? "Meeting" : "Visit"

	const bookedTypes = docTypesQ.data ?? []

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[90vh] w-full max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
				<div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-6 py-5">
					<DialogHeader className="space-y-2 pb-1 text-left">
						<DialogTitle className="text-lg">Send review quote</DialogTitle>
						<DialogDescription className="leading-relaxed">
							Validate the document and set per-document fees.{" "}
							{isRen
								? "Meeting time and notarial act are optional — the client must accept before the REN session is scheduled."
								: "Visit time and notarial act are optional — the client must accept before you open QuickSign."}
						</DialogDescription>
					</DialogHeader>

					{request && (
						<form id="send-review-quote-form" onSubmit={handleSubmit} className="mt-6 space-y-6">
							{request.proposedSlots.length > 0 && (
								<section className="space-y-2">
									<Label className="text-sm font-medium">Client&apos;s preferred times</Label>
									<div className="flex flex-wrap gap-2">
										{request.proposedSlots.map(slot => (
											<Button
												key={slot}
												type="button"
												size="sm"
												variant="outline"
												onClick={() => pickSlot(slot)}
											>
												{formatSlotIso(slot)}
											</Button>
										))}
									</div>
								</section>
							)}

							<section className="space-y-3">
								<h3 className="text-sm font-medium">{scheduleLabel} details</h3>
								<div className="bg-muted/30 space-y-4 rounded-lg border p-4">
									<div className="grid gap-4 sm:grid-cols-2">
										<div className="space-y-2">
											<Label htmlFor="rq-date">{scheduleLabel} date (optional)</Label>
											<Input
												id="rq-date"
												type="date"
												className="w-full"
												value={date}
												onChange={e => setDate(e.target.value)}
											/>
										</div>
										<div className="space-y-2">
											<Label htmlFor="rq-time">{scheduleLabel} time (optional)</Label>
											<Input
												id="rq-time"
												type="time"
												className="w-full"
												value={time}
												onChange={e => setTime(e.target.value)}
											/>
										</div>
										<div className="space-y-2">
											<Label htmlFor="rq-duration">Duration in minutes (optional)</Label>
											<Input
												id="rq-duration"
												type="number"
												min={15}
												max={240}
												className="w-full"
												placeholder="60"
												value={duration}
												onChange={e => setDuration(e.target.value)}
											/>
										</div>
										<div className="space-y-2">
											<Label htmlFor="rq-primary-act">Primary notarial act (optional)</Label>
											<Select
												value={primaryAct || "__unset__"}
												onValueChange={v =>
													setPrimaryAct(v === "__unset__" ? "" : (v as NotarizationType))
												}
											>
												<SelectTrigger id="rq-primary-act" className="w-full">
													{primaryAct
														? (NOTARIZATION_TYPE_OPTIONS.find(o => o.value === primaryAct)
																?.label ?? primaryAct)
														: "Use per-document acts"}
												</SelectTrigger>
												<SelectContent>
													<SelectItem value="__unset__">Use per-document acts</SelectItem>
													{NOTARIZATION_TYPE_OPTIONS.filter(o =>
														actOptions.includes(o.value)
													).map(t => (
														<SelectItem key={t.value} value={t.value}>
															{t.label}
														</SelectItem>
													))}
												</SelectContent>
											</Select>
										</div>
									</div>
								</div>
							</section>

							<section className="space-y-3">
								<div className="flex items-baseline justify-between gap-3">
									<h3 className="text-sm font-medium">Documents &amp; fees</h3>
									<p className="text-muted-foreground text-xs">
										{lines.length} document{lines.length === 1 ? "" : "s"}
									</p>
								</div>

								<div className="space-y-4">
									{lines.map((line, index) => {
										const isViewBusy =
											fileBusy?.id === line.fileObjectId && fileBusy.action === "view"
										const isDownloadBusy =
											fileBusy?.id === line.fileObjectId && fileBusy.action === "download"
										return (
											<article
												key={line.fileObjectId}
												className="bg-muted/20 space-y-4 rounded-lg border p-4"
											>
												<div className="flex items-start justify-between gap-3 border-b pb-3">
													<div className="min-w-0 space-y-1">
														<p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
															Document {index + 1}
														</p>
														<p className="truncate text-sm font-medium" title={line.label}>
															{line.label}
														</p>
													</div>
													<div className="flex shrink-0 gap-2">
														<Button
															type="button"
															variant="outline"
															size="sm"
															disabled={fileBusy !== null}
															onClick={() => void handleView(line.fileObjectId)}
														>
															<HugeiconsIcon icon={ViewFreeIcons} className="size-3.5" />
															<span className="ml-1.5">{isViewBusy ? "…" : "View"}</span>
														</Button>
														<Button
															type="button"
															variant="outline"
															size="sm"
															disabled={fileBusy !== null}
															onClick={() =>
																void handleDownload(line.fileObjectId, line.label)
															}
														>
															<HugeiconsIcon icon={Download04FreeIcons} className="size-3.5" />
															<span className="ml-1.5">{isDownloadBusy ? "…" : "Save"}</span>
														</Button>
													</div>
												</div>

												<div className="grid gap-4 sm:grid-cols-2">
													<div className="space-y-2">
														<Label>Notarial act</Label>
														<Select
															value={line.notarizationType}
															onValueChange={v =>
																patchLine(line.fileObjectId, {
																	notarizationType: v as NotarizationType,
																})
															}
														>
															<SelectTrigger className="w-full">
																{NOTARIZATION_TYPE_LABELS[line.notarizationType]}
															</SelectTrigger>
															<SelectContent>
																{NOTARIZATION_TYPE_OPTIONS.filter(o =>
																	actOptions.includes(o.value)
																).map(t => (
																	<SelectItem key={t.value} value={t.value}>
																		{t.label}
																	</SelectItem>
																))}
															</SelectContent>
														</Select>
													</div>
													<div className="space-y-2">
														<Label htmlFor={`rq-fee-${line.fileObjectId}`}>Fee (PHP)</Label>
														<Input
															id={`rq-fee-${line.fileObjectId}`}
															type="number"
															min={1}
															className="w-full"
															value={line.feePhp}
															onChange={e =>
																patchLine(line.fileObjectId, { feePhp: e.target.value })
															}
														/>
													</div>
													{bookedTypes.length > 0 && (
														<div className="space-y-2 sm:col-span-2">
															<Label>Notarial service (optional)</Label>
															<Select
																value={line.enpDocumentTypeId}
																onValueChange={v => {
																	const t = bookedTypes.find(bt => bt.id === v)
																	patchLine(line.fileObjectId, {
																		enpDocumentTypeId: v ?? "",
																		...(t ? { feePhp: String(t.pricePhp) } : {}),
																	})
																}}
															>
																<SelectTrigger className="w-full">
																	{bookedTypes.find(t => t.id === line.enpDocumentTypeId)
																		?.name ?? "Select type"}
																</SelectTrigger>
																<SelectContent>
																	{bookedTypes.map(t => (
																		<SelectItem key={t.id} value={t.id}>
																			{t.name} · ₱{t.pricePhp.toLocaleString("en-PH")}
																		</SelectItem>
																	))}
																</SelectContent>
															</Select>
														</div>
													)}
												</div>
											</article>
										)
									})}
								</div>
							</section>

							<section className="space-y-2">
								<Label htmlFor="rq-notes">Notes for client (optional)</Label>
								<Textarea
									id="rq-notes"
									value={notes}
									onChange={e => setNotes(e.target.value)}
									rows={3}
									placeholder="Add any instructions or context for the client…"
									className="min-h-20 resize-none"
								/>
							</section>
						</form>
					)}
				</div>

				<div className="bg-background flex shrink-0 flex-col gap-4 border-t px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
					<p className="text-muted-foreground text-sm leading-none">
						Total quoted{" "}
						<span className="text-foreground inline-flex items-baseline gap-1 text-base font-semibold tabular-nums">
							<span>₱</span>
							<span>{totalPhp.toLocaleString("en-PH")}</span>
						</span>
					</p>
					<div className="flex shrink-0 flex-row justify-end gap-2">
						<Button
							variant="outline"
							onClick={() => onOpenChange(false)}
							disabled={sendQuote.isPending}
						>
							Cancel
						</Button>
						<Button type="submit" form="send-review-quote-form" disabled={sendQuote.isPending}>
							{sendQuote.isPending ? "Sending…" : "Send quote"}
						</Button>
					</div>
				</div>
			</DialogContent>
		</Dialog>
	)
}
