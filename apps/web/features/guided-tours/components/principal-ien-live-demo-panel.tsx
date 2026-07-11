"use client"

import * as React from "react"
import { Download04FreeIcons, ViewFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { formatSlotIso } from "@/features/document-review/lib/constants"
import {
	getIenLiveDemoSnapshot,
	isPrincipalDemoActive,
	openPrincipalReviewQuoteForDemo,
	subscribeIenLiveDemo,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { ienLiveDemo } from "@/features/guided-tours/lib/ien-live-demo-data"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

import { IenDemoPreviewBadge } from "./ien-demo-preview-badge"

function useIenLiveDemo() {
	React.useSyncExternalStore(subscribeIenLiveDemo, getIenLiveDemoSnapshot, () => "")
}

function ReviewCallout({ children, className }: { children: React.ReactNode; className?: string }) {
	return (
		<div className={cn("rounded-lg border px-3 py-2.5 text-xs leading-relaxed", className)}>
			{children}
		</div>
	)
}

export function PrincipalIenLiveDemoPanel() {
	useIenLiveDemo()

	if (!isPrincipalDemoActive()) return null

	const quoteTotal = ienLiveDemo.quote.feePhp

	return (
		<div className="mb-4">
			<IenDemoPreviewBadge />
			<Card id={tourAnchors.principalDemoCard} size="sm" className="w-full">
				<CardContent className="flex flex-col gap-3">
					<div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
						<div className="min-w-0 flex-1 space-y-1">
							<div className="flex flex-wrap items-center gap-2">
								<h3 className="text-sm font-semibold wrap-break-word">
									{ienLiveDemo.upload.title}
								</h3>
								<Badge variant="secondary" className="text-[10px]">
									Quote sent
								</Badge>
							</div>
							<p className="text-muted-foreground text-xs leading-snug">
								To {ienLiveDemo.upload.enpName} · {ienLiveDemo.upload.createdAtLabel} ·{" "}
								{ienLiveDemo.upload.sessionModeLabel} ·{" "}
								<span className="text-foreground font-medium">
									₱{quoteTotal.toLocaleString("en-PH")} quoted
								</span>
							</p>
						</div>

						<div className="flex shrink-0 flex-wrap items-center gap-2">
							<Button
								type="button"
								id={tourAnchors.principalReviewQuoteBtn}
								size="sm"
								onClick={openPrincipalReviewQuoteForDemo}
							>
								Review quote
							</Button>
							<Button type="button" size="sm" variant="outline">
								Cancel
							</Button>
						</div>
					</div>

					<ReviewCallout className="border-border bg-muted/30">
						<p className="font-medium">Quote ready for your review</p>
						<div className="text-muted-foreground mt-1 space-y-1 text-sm">
							<p>Proposed visit times:</p>
							<ul className="list-inside list-disc">
								{ienLiveDemo.quote.visitSlotIsos.map(slot => (
									<li key={slot}>{formatSlotIso(slot)}</li>
								))}
							</ul>
						</div>
						{ienLiveDemo.quote.notes ? (
							<p className="text-muted-foreground mt-1.5 whitespace-pre-wrap">
								{ienLiveDemo.quote.notes}
							</p>
						) : null}
					</ReviewCallout>

					<ul className="divide-border divide-y overflow-hidden rounded-lg border">
						<li className="flex items-center gap-3 px-3 py-2.5 text-xs">
							<div className="min-w-0 flex-1">
								<p className="truncate font-medium" title={ienLiveDemo.upload.fileName}>
									{ienLiveDemo.upload.fileName}
								</p>
								<div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
									<span>{ienLiveDemo.upload.fileSizeLabel}</span>
									<span aria-hidden>·</span>
									<Badge variant="outline" className="h-5 px-1.5 text-[10px] font-normal">
										{ienLiveDemo.quote.notarialActLabel}
									</Badge>
									<span aria-hidden>·</span>
									<span className="text-foreground font-medium">
										₱{quoteTotal.toLocaleString("en-PH")}
									</span>
								</div>
							</div>
							<div className="flex shrink-0 items-center gap-0.5">
								<Button
									type="button"
									size="icon-sm"
									variant="ghost"
									tabIndex={-1}
									aria-label={`View ${ienLiveDemo.upload.fileName}`}
									title="View"
								>
									<HugeiconsIcon icon={ViewFreeIcons} className="size-3.5" strokeWidth={2} />
								</Button>
								<Button
									type="button"
									size="icon-sm"
									variant="ghost"
									tabIndex={-1}
									aria-label={`Download ${ienLiveDemo.upload.fileName}`}
									title="Download"
								>
									<HugeiconsIcon icon={Download04FreeIcons} className="size-3.5" strokeWidth={2} />
								</Button>
							</div>
						</li>
					</ul>
				</CardContent>
			</Card>
		</div>
	)
}
