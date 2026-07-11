"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"
import {
	getIenLiveDemoSnapshot,
	isPrincipalPaymentOpen,
	isPrincipalReviewQuoteOpen,
	subscribeIenLiveDemo,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { ienLiveDemo } from "@/features/guided-tours/lib/ien-live-demo-data"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

function useIenLiveDemo() {
	React.useSyncExternalStore(subscribeIenLiveDemo, getIenLiveDemoSnapshot, () => "")
}

export function PrincipalReviewQuoteDemoDialog() {
	useIenLiveDemo()
	const open = isPrincipalReviewQuoteOpen()
	const [selectedSlot, setSelectedSlot] = React.useState(0)

	return (
		<Dialog open={open} onOpenChange={() => undefined}>
			<DialogContent
				className="max-h-[min(90vh,44rem)] w-full max-w-[calc(100%-2rem)] overflow-x-hidden overflow-y-auto sm:max-w-2xl"
				showCloseButton={false}
			>
				<DialogHeader>
					<DialogTitle>Review notary quote</DialogTitle>
					<DialogDescription>
						Guide preview — your notary proposed visit times and fees for this IEN session.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-4">
					<div id={tourAnchors.principalQuoteSlots} className="space-y-2">
						<p className="text-muted-foreground text-xs font-medium">Choose your preferred visit time</p>
						<div className="space-y-2">
							{ienLiveDemo.quote.visitSlotDrafts.map((slot, index) => {
								const label = `${slot.date} · ${slot.time}`
								const active = selectedSlot === index
								return (
									<button
										key={label}
										type="button"
										onClick={() => setSelectedSlot(index)}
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
										<span className="font-medium">{label}</span>
									</button>
								)
							})}
						</div>
					</div>

					<ul className="space-y-2">
						<li className="flex items-start justify-between gap-3 rounded-lg border p-3 text-sm">
							<div className="min-w-0">
								<p className="truncate font-medium">{ienLiveDemo.upload.fileName}</p>
								<p className="text-muted-foreground text-xs">{ienLiveDemo.quote.notarialActLabel}</p>
							</div>
							<p className="shrink-0 font-medium">
								₱{ienLiveDemo.quote.feePhp.toLocaleString("en-PH")}
							</p>
						</li>
					</ul>

					<div className="bg-muted/50 rounded-lg p-3 text-sm">
						<p className="text-muted-foreground mb-1 text-xs font-medium">Notary notes</p>
						<p>{ienLiveDemo.quote.notes}</p>
					</div>

					<p className="text-sm font-semibold">
						Total: ₱{ienLiveDemo.quote.feePhp.toLocaleString("en-PH")}
					</p>

					<DialogFooter className="gap-2 sm:justify-between">
						<Button type="button" variant="outline">
							Decline
						</Button>
						<Button type="button" id={tourAnchors.principalPayNowBtn}>
							Pay now
						</Button>
					</DialogFooter>
				</div>
			</DialogContent>
		</Dialog>
	)
}

export function PrincipalPayQuoteDemoDialog() {
	const open = isPrincipalPaymentOpen()
	const [paymentMethod, setPaymentMethod] = React.useState<"online" | "cash">("online")

	useIenLiveDemo()

	return (
		<Dialog open={open} onOpenChange={() => undefined}>
			<DialogContent
				className="max-h-[min(90vh,44rem)] w-full max-w-[calc(100%-2rem)] overflow-x-hidden overflow-y-auto sm:max-w-lg"
				showCloseButton={false}
			>
				<DialogHeader>
					<DialogTitle>Pay session fees</DialogTitle>
					<DialogDescription>
						Choose how you will pay, then confirm your in-person appointment.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-4">
					<div id={tourAnchors.principalPaymentMethod} className="space-y-2">
						<p className="text-xs font-medium">Payment method</p>
						<div className="grid gap-2">
							<button
								type="button"
								onClick={() => setPaymentMethod("online")}
								className={cn(
									"rounded-lg border p-3 text-left text-sm transition-colors",
									paymentMethod === "online" && "border-primary bg-primary/5 ring-primary/30 ring-1"
								)}
							>
								Pay online (AltPayNet)
							</button>
							<button
								type="button"
								onClick={() => setPaymentMethod("cash")}
								className={cn(
									"rounded-lg border p-3 text-left text-sm transition-colors",
									paymentMethod === "cash" && "border-primary bg-primary/5 ring-primary/30 ring-1"
								)}
							>
								Pay cash in person at the session
							</button>
						</div>
					</div>

					{paymentMethod === "online" ? (
						<div className="bg-muted/50 space-y-3 rounded-lg border p-4 text-sm">
							<p className="text-muted-foreground text-xs font-medium">AltPayNet checkout (demo)</p>
							<div className="space-y-2">
								<div className="flex justify-between">
									<span>Notarial fees</span>
									<span>₱{ienLiveDemo.quote.feePhp.toLocaleString("en-PH")}</span>
								</div>
								<div className="flex justify-between">
									<span>Platform fee</span>
									<span>₱0</span>
								</div>
								<div className="border-t pt-2 font-semibold">
									<div className="flex justify-between">
										<span>Total due</span>
										<span>₱{ienLiveDemo.quote.feePhp.toLocaleString("en-PH")}</span>
									</div>
								</div>
							</div>
							<p className="text-muted-foreground text-xs">
								In the live app, you complete checkout here. This demo skips real payment.
							</p>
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

				<DialogFooter className="gap-2 sm:justify-between">
					<Button type="button" variant="outline">
						Back
					</Button>
					<Button type="button" id={tourAnchors.principalConfirmPaymentBtn}>
						{paymentMethod === "cash" ? "Confirm (pay cash)" : "Complete demo payment"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
