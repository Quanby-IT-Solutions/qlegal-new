"use client"

import * as React from "react"
import { Download04FreeIcons, ViewFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useNextStep } from "nextstepjs"
import { createPortal } from "react-dom"

import {
	adjustQuotedFeePhpForEdstAmount,
	EDST_COUNT_DEFAULT,
	parseEdstAmountPhp,
	parseQuotedFeePhp,
	seedQuotedFeePhp,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import { QuoteSigningModeField } from "@/features/document-review/components/quote-signing-mode-field"
import { EdstQuoteAttach } from "@/features/edst/components/edst-quote-attach"
import {
	getIenLiveDemoSnapshot,
	isEnpDemoActive,
	subscribeIenLiveDemo,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { ienLiveDemo } from "@/features/guided-tours/lib/ien-live-demo-data"
import { shouldShowEnpSendQuoteDialog } from "@/features/guided-tours/lib/ien-live-demo-tour-ui"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

function useIenLiveDemo() {
	React.useSyncExternalStore(subscribeIenLiveDemo, getIenLiveDemoSnapshot, () => "")
}

export function EnpSendQuoteDemoDialog() {
	useIenLiveDemo()
	const { currentTour, currentStep, isNextStepVisible } = useNextStep()
	const open = shouldShowEnpSendQuoteDialog(currentTour, currentStep, isNextStepVisible)
	const [mounted, setMounted] = React.useState(false)
	const [edstCount, setEdstCount] = React.useState(EDST_COUNT_DEFAULT)
	const [edstAmountPhp, setEdstAmountPhp] = React.useState("")
	const [edstAtcCode, setEdstAtcCode] = React.useState("")
	const [feePhp, setFeePhp] = React.useState(() => seedQuotedFeePhp(ienLiveDemo.quote.feePhp, 0))

	React.useEffect(() => {
		setMounted(true)
	}, [])

	if (!isEnpDemoActive() || !mounted || !open) return null

	return createPortal(
		<>
			<div
				className="pointer-events-none fixed inset-0 z-[1200] bg-black/50 supports-backdrop-filter:backdrop-blur-xs"
				aria-hidden
			/>
			<div
				role="dialog"
				aria-modal
				data-ien-demo-quote-dialog=""
				className="bg-popover text-popover-foreground ring-foreground/10 pointer-events-auto fixed top-1/2 left-1/2 z-[1200] flex max-h-[90vh] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-0 overflow-hidden rounded-xl text-sm ring-1 sm:max-w-3xl"
			>
				<div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-6 py-5">
					<div className="space-y-2 pb-1 text-left">
						<h2 className="text-lg font-medium">Send quote</h2>
						<p className="text-muted-foreground leading-relaxed">
							Review each document and send quote for client to review. EDST is non-refundable. Once
							completed go to Appointments for plotting of signatures.
						</p>
					</div>

					<form id="ien-demo-send-review-quote-form" className="mt-6 space-y-6">
						<section id={tourAnchors.enpSendQuoteDocumentsFees} className="space-y-3">
							<div className="flex items-baseline justify-between gap-3">
								<h3 className="text-sm font-medium">Documents &amp; fees</h3>
								<p className="text-muted-foreground text-xs">1 document</p>
							</div>
							<article className="bg-muted/20 space-y-4 rounded-lg border p-4">
								<div className="flex items-start justify-between gap-3 border-b pb-3">
									<div className="min-w-0 space-y-1">
										<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
											Document 1
										</p>
										<p className="truncate text-sm font-medium">{ienLiveDemo.upload.fileName}</p>
									</div>
									<div className="flex shrink-0 gap-2">
										<Button type="button" variant="outline" size="sm" tabIndex={-1}>
											<HugeiconsIcon icon={ViewFreeIcons} className="size-3.5" />
											<span className="ml-1.5">View</span>
										</Button>
										<Button type="button" variant="outline" size="sm" tabIndex={-1}>
											<HugeiconsIcon icon={Download04FreeIcons} className="size-3.5" />
											<span className="ml-1.5">Save</span>
										</Button>
									</div>
								</div>
								<div className="grid gap-4 sm:grid-cols-2">
									<div className="space-y-2">
										<Label>Notarial act</Label>
										<Select value="acknowledgment" disabled>
											<SelectTrigger className="w-full">
												{ienLiveDemo.quote.notarialActLabel}
											</SelectTrigger>
											<SelectContent>
												<SelectItem value="acknowledgment">
													{ienLiveDemo.quote.notarialActLabel}
												</SelectItem>
											</SelectContent>
										</Select>
									</div>
									<div className="space-y-2">
										<Label htmlFor="ien-demo-rq-fee">Fee (PHP)</Label>
										<Input id="ien-demo-rq-fee" readOnly tabIndex={-1} value={String(feePhp)} />
									</div>
									<div className="space-y-2 sm:col-span-2">
										<Label>Document type</Label>
										<Select value="jurat" disabled>
											<SelectTrigger className="w-full">
												{ienLiveDemo.quote.notarialServiceLabel}
											</SelectTrigger>
											<SelectContent>
												<SelectItem value="jurat">
													{ienLiveDemo.quote.notarialServiceLabel}
												</SelectItem>
											</SelectContent>
										</Select>
									</div>
									<div className="space-y-2 sm:col-span-2">
										<QuoteSigningModeField
											idPrefix="ien-demo-rq-signing"
											value="pre_signed"
											onChange={() => {}}
											disabled
										/>
									</div>
								</div>
								<EdstQuoteAttach
									editable
									count={edstCount}
									amountPhp={edstAmountPhp}
									atcCode={edstAtcCode}
									documentType={ienLiveDemo.upload.fileName}
									onCountChange={nextCount => {
										const previous = edstCount > 0 ? parseEdstAmountPhp(edstAmountPhp) : 0
										const next = nextCount > 0 ? parseEdstAmountPhp(edstAmountPhp) : 0
										setFeePhp(current =>
											adjustQuotedFeePhpForEdstAmount(parseQuotedFeePhp(current), previous, next)
										)
										if (nextCount === 0) {
											setEdstAmountPhp("")
											setEdstAtcCode("")
										}
										setEdstCount(nextCount)
									}}
									onAmountChange={value => {
										const previous = edstCount > 0 ? parseEdstAmountPhp(edstAmountPhp) : 0
										setFeePhp(current =>
											adjustQuotedFeePhpForEdstAmount(
												parseQuotedFeePhp(current),
												previous,
												parseEdstAmountPhp(value)
											)
										)
										setEdstAmountPhp(value)
									}}
									onAtcCodeChange={setEdstAtcCode}
								/>
							</article>
						</section>

						<section id={tourAnchors.enpSendQuoteNotes} className="space-y-2">
							<Label htmlFor="ien-demo-rq-notes">Notes for client (optional)</Label>
							<Textarea
								id="ien-demo-rq-notes"
								readOnly
								tabIndex={-1}
								rows={3}
								value={ienLiveDemo.quote.notes}
								className="min-h-20 resize-none"
							/>
						</section>
					</form>
				</div>

				<div className="bg-background flex shrink-0 flex-col gap-4 border-t px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
					<p className="text-muted-foreground text-sm leading-none">
						Total quoted{" "}
						<span className="text-foreground inline-flex items-baseline gap-1 text-base font-semibold tabular-nums">
							<span>₱</span>
							<span>{feePhp.toLocaleString("en-PH")}</span>
						</span>
					</p>
					<div
						id={tourAnchors.enpSendQuoteSubmit}
						className="flex shrink-0 flex-row justify-end gap-2"
					>
						<Button type="button" variant="outline" tabIndex={-1}>
							Cancel
						</Button>
						<Button type="button" tabIndex={-1}>
							Send quote
						</Button>
					</div>
				</div>
			</div>
		</>,
		document.body
	)
}
