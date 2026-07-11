"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import { useNextStep } from "nextstepjs"

import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { cn } from "@/core/lib/utils"
import { MeetingFeeBreakdownView } from "@/features/appointments/components/meeting/meeting-fee-breakdown"
import { formatSlotIso } from "@/features/document-review/lib/constants"
import {
	getIenLiveDemoSnapshot,
	isPrincipalDemoActive,
	subscribeIenLiveDemo,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { ienLiveDemo } from "@/features/guided-tours/lib/ien-live-demo-data"
import {
	shouldShowPrincipalPaymentDialog,
	shouldShowPrincipalReviewQuoteDialog,
} from "@/features/guided-tours/lib/ien-live-demo-tour-ui"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

function useIenLiveDemo() {
	React.useSyncExternalStore(subscribeIenLiveDemo, getIenLiveDemoSnapshot, () => "")
}

function DemoDialogBackdrop() {
	return (
		<div
			className="pointer-events-none fixed inset-0 z-[1200] bg-black/50 supports-backdrop-filter:backdrop-blur-xs"
			aria-hidden
		/>
	)
}

export function PrincipalReviewQuoteDemoDialog() {
	useIenLiveDemo()
	const { currentTour, currentStep, isNextStepVisible } = useNextStep()
	const open = shouldShowPrincipalReviewQuoteDialog(currentTour, currentStep, isNextStepVisible)
	const [mounted, setMounted] = React.useState(false)
	const [selectedSlot, setSelectedSlot] = React.useState(ienLiveDemo.quote.visitSlotIsos[0] ?? "")

	React.useEffect(() => {
		setMounted(true)
	}, [])

	if (!isPrincipalDemoActive() || !mounted || !open) return null

	const offeredSlots = ienLiveDemo.quote.visitSlotIsos
	const quoteTotalPhp = ienLiveDemo.quote.feePhp

	return createPortal(
		<>
			<DemoDialogBackdrop />
			<div
				role="dialog"
				aria-modal
				aria-labelledby="ien-demo-review-quote-title"
				data-ien-demo-principal-quote-dialog=""
				className="bg-popover text-popover-foreground ring-foreground/10 pointer-events-auto fixed top-1/2 left-1/2 z-[1200] flex max-h-[min(90vh,44rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl text-sm ring-1 sm:max-w-2xl"
			>
				<div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-6 py-5">
					<div className="space-y-2 pb-1 text-left">
						<h2 id="ien-demo-review-quote-title" className="text-lg font-medium">
							Review notary quote
						</h2>
						<p className="text-muted-foreground leading-relaxed">
							Your notary reviewed your document and proposed fees plus {offeredSlots.length}{" "}
							visit times.
						</p>
					</div>

					<div className="mt-6 space-y-4">
						<div id={tourAnchors.principalQuoteSlots} className="space-y-2">
							<p className="text-muted-foreground text-xs font-medium">
								Choose your preferred visit time
							</p>
							<div className="space-y-2">
								{offeredSlots.map((slot, index) => {
									const active = selectedSlot === slot
									return (
										<button
											key={slot}
											type="button"
											onClick={() => setSelectedSlot(slot)}
											className={cn(
												"hover:bg-muted/60 flex w-full items-center gap-3 rounded-lg border p-3 text-left text-sm transition-colors",
												active && "border-primary bg-primary/5 ring-primary/30 ring-1"
											)}
										>
											<span
												className={cn(
													"flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
													active
														? "border-primary bg-primary text-primary-foreground"
														: "bg-background text-muted-foreground"
												)}
											>
												{index + 1}
											</span>
											<span className="font-medium">{formatSlotIso(slot)}</span>
										</button>
									)
								})}
							</div>
						</div>

						<ul className="space-y-2">
							<li className="flex items-start justify-between gap-3 rounded-lg border p-3 text-sm">
								<div className="min-w-0">
									<p className="truncate font-medium">{ienLiveDemo.upload.fileName}</p>
									<p className="text-muted-foreground text-xs">
										{ienLiveDemo.quote.notarialActLabel}
									</p>
								</div>
								<p className="shrink-0 font-medium">
									₱{quoteTotalPhp.toLocaleString("en-PH")}
								</p>
							</li>
						</ul>

						{ienLiveDemo.quote.notes ? (
							<div className="bg-muted/50 rounded-lg p-3 text-sm">
								<p className="text-muted-foreground mb-1 text-xs font-medium">Notary notes</p>
								<p>{ienLiveDemo.quote.notes}</p>
							</div>
						) : null}

						<p className="text-sm font-semibold">
							Total: ₱{quoteTotalPhp.toLocaleString("en-PH")}
						</p>
					</div>
				</div>

				<div className="bg-background flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-6 py-4">
					<Button type="button" variant="outline" tabIndex={-1}>
						Decline
					</Button>
					<Button type="button" id={tourAnchors.principalPayNowBtn} tabIndex={-1}>
						Pay now
					</Button>
				</div>
			</div>
		</>,
		document.body
	)
}

export function PrincipalPayQuoteDemoDialog() {
	useIenLiveDemo()
	const { currentTour, currentStep, isNextStepVisible } = useNextStep()
	const open = shouldShowPrincipalPaymentDialog(currentTour, currentStep, isNextStepVisible)
	const [mounted, setMounted] = React.useState(false)
	const [paymentMethod, setPaymentMethod] = React.useState<"online" | "cash">("online")
	const [selectedBrand, setSelectedBrand] = React.useState("Card")

	React.useEffect(() => {
		setMounted(true)
	}, [])

	if (!isPrincipalDemoActive() || !mounted || !open) return null

	const breakdown = ienLiveDemo.quote.paymentBreakdown
	const showOnlineFlow = paymentMethod === "online"

	return createPortal(
		<>
			<DemoDialogBackdrop />
			<div
				role="dialog"
				aria-modal
				aria-labelledby="ien-demo-pay-quote-title"
				data-ien-demo-principal-quote-dialog=""
				className="bg-popover text-popover-foreground ring-foreground/10 pointer-events-auto fixed top-1/2 left-1/2 z-[1200] flex max-h-[min(90vh,44rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl text-sm ring-1 sm:max-w-lg"
			>
				<div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-6 py-5">
					<div className="space-y-2 pb-1 text-left">
						<h2 id="ien-demo-pay-quote-title" className="text-lg font-medium">
							Pay session fees
						</h2>
						<p className="text-muted-foreground leading-relaxed">
							{showOnlineFlow
								? "Pay online to confirm your appointment. Your notary can start once payment succeeds."
								: "Choose how you will pay, then confirm your appointment."}
						</p>
					</div>

					<div className="mt-6 space-y-4">
						<div id={tourAnchors.principalPaymentMethod} className="space-y-2">
							<Label className="text-xs">Payment method</Label>
							<RadioGroup
								value={paymentMethod}
								onValueChange={value => setPaymentMethod(value as "online" | "cash")}
								className="grid gap-2"
							>
								<div className="flex items-center gap-2 rounded-lg border p-3">
									<RadioGroupItem value="online" id="ien-demo-quote-pay-online" />
									<Label
										htmlFor="ien-demo-quote-pay-online"
										className="cursor-pointer font-normal"
									>
										Pay online (AltPayNet)
									</Label>
								</div>
								<div className="flex items-center gap-2 rounded-lg border p-3">
									<RadioGroupItem value="cash" id="ien-demo-quote-pay-cash" />
									<Label htmlFor="ien-demo-quote-pay-cash" className="cursor-pointer font-normal">
										Pay cash in person at the session
									</Label>
								</div>
							</RadioGroup>
						</div>

						{showOnlineFlow ? (
							<div className="space-y-4">
								<div className="bg-muted/30 space-y-3 rounded-lg border p-4">
									<p className="text-muted-foreground text-xs font-medium">Fee breakdown</p>
									<MeetingFeeBreakdownView breakdown={breakdown} />
								</div>

								<div className="space-y-2">
									<Label className="text-xs">Payment method</Label>
									<div className="grid gap-2">
										{["Card", "GCash", "Maya"].map(brand => (
											<button
												key={brand}
												type="button"
												onClick={() => setSelectedBrand(brand)}
												className={cn(
													"flex items-center gap-2 rounded-lg border p-3 text-left text-sm transition-colors",
													selectedBrand === brand &&
														"border-primary bg-primary/5 ring-primary/30 ring-1"
												)}
											>
												<span
													className={cn(
														"flex size-4 shrink-0 items-center justify-center rounded-full border",
														selectedBrand === brand
															? "border-primary bg-primary"
															: "border-muted-foreground/40"
													)}
												>
													{selectedBrand === brand ? (
														<span className="bg-primary-foreground size-1.5 rounded-full" />
													) : null}
												</span>
												{brand}
											</button>
										))}
									</div>
								</div>
							</div>
						) : (
							<div className="bg-muted/50 space-y-2 rounded-lg p-3 text-sm">
								<p className="text-muted-foreground text-xs">
									You will pay your notary in cash at the in-person session. No online payment is
									required now.
								</p>
								<p className="font-semibold">
									Notarial fees due at session: ₱{ienLiveDemo.quote.feePhp.toLocaleString("en-PH")}
								</p>
							</div>
						)}
					</div>
				</div>

				<div className="bg-background flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-6 py-4">
					<Button type="button" variant="outline" tabIndex={-1}>
						Back
					</Button>
					{showOnlineFlow ? (
						<p className="text-muted-foreground text-xs sm:mr-auto">
							Complete checkout above to confirm
						</p>
					) : null}
					<Button type="button" id={tourAnchors.principalConfirmPaymentBtn} tabIndex={-1}>
						{showOnlineFlow ? "Complete demo payment" : "Confirm (pay cash)"}
					</Button>
				</div>
			</div>
		</>,
		document.body
	)
}
