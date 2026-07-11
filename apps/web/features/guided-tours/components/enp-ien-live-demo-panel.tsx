"use client"

import * as React from "react"
import { useNextStep } from "nextstepjs"
import { Download04FreeIcons, ViewFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import {
	getIenLiveDemoSnapshot,
	isEnpDemoActive,
	subscribeIenLiveDemo,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { ienLiveDemo } from "@/features/guided-tours/lib/ien-live-demo-data"
import { shouldShowEnpDemoApprove } from "@/features/guided-tours/lib/ien-live-demo-tour-ui"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

import { IenDemoPreviewBadge } from "./ien-demo-preview-badge"

function useIenLiveDemo() {
	React.useSyncExternalStore(subscribeIenLiveDemo, getIenLiveDemoSnapshot, () => "")
}

function DemoFileRow() {
	return (
		<div className="divide-border divide-y overflow-hidden rounded-lg border">
			<div className="flex items-center gap-3 px-3 py-2.5 text-xs">
				<div className="min-w-0 flex-1">
					<p className="truncate font-medium">{ienLiveDemo.upload.fileName}</p>
					<p className="text-muted-foreground mt-0.5">{ienLiveDemo.upload.fileSizeLabel}</p>
				</div>
				<div className="flex shrink-0 gap-1">
					<Button type="button" variant="ghost" size="icon-sm" className="size-8" tabIndex={-1}>
						<HugeiconsIcon icon={ViewFreeIcons} className="size-4" />
						<span className="sr-only">View</span>
					</Button>
					<Button type="button" variant="ghost" size="icon-sm" className="size-8" tabIndex={-1}>
						<HugeiconsIcon icon={Download04FreeIcons} className="size-4" />
						<span className="sr-only">Download</span>
					</Button>
				</div>
			</div>
		</div>
	)
}

export function EnpIenLiveDemoPanel() {
	useIenLiveDemo()
	const { currentTour, currentStep, isNextStepVisible } = useNextStep()

	if (!isEnpDemoActive()) return null

	const showApprove = shouldShowEnpDemoApprove(currentTour, currentStep, isNextStepVisible)

	return (
		<div className="mb-4">
			<IenDemoPreviewBadge />
			<Card id={tourAnchors.enpTourMockCard} size="sm" className="border-primary/30 w-full">
				<CardContent className="flex flex-col gap-3 pt-5">
					<div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
						<div className="min-w-0 flex-1 space-y-1">
							<div className="flex flex-wrap items-center gap-2">
								<h3 className="text-sm font-semibold">{ienLiveDemo.upload.title}</h3>
								<Badge variant="secondary" className="text-[10px]">
									{showApprove ? "Awaiting notary" : "Awaiting review"}
								</Badge>
							</div>
							<p className="text-muted-foreground text-xs leading-snug">
								{showApprove
									? `From ${ienLiveDemo.upload.clientName} · shared pool · ${ienLiveDemo.upload.createdAtLabel} · ${ienLiveDemo.upload.sessionModeLabel}`
									: `From ${ienLiveDemo.upload.clientName} · ${ienLiveDemo.upload.createdAtLabel} · ${ienLiveDemo.upload.sessionModeLabel}`}
							</p>
						</div>

						<div className="flex shrink-0 flex-wrap items-center gap-2">
							<Button type="button" size="sm" variant="outline" tabIndex={-1}>
								Messages
							</Button>
							<Button
								type="button"
								id={tourAnchors.enpTourApproveBtn}
								size="sm"
								className={cn(!showApprove && "hidden")}
								tabIndex={showApprove ? 0 : -1}
							>
								Approve
							</Button>
							<Button
								type="button"
								size="sm"
								variant="outline"
								className={cn(showApprove && "hidden")}
								tabIndex={-1}
							>
								Reject
							</Button>
							<Button
								type="button"
								id={tourAnchors.enpTourSendQuoteBtn}
								size="sm"
								className={cn(showApprove && "hidden")}
								tabIndex={showApprove ? -1 : 0}
							>
								Send quote
							</Button>
						</div>
					</div>

					{showApprove ? (
						<div className="border-border bg-muted/30 rounded-lg border px-3 py-2.5 text-xs leading-relaxed">
							<p className="font-medium">New client upload</p>
							<p className="text-muted-foreground mt-0.5">
								Visible to all certified ENPs until someone claims it. Review the document(s), claim
								the upload, then contact the client in Messages.
							</p>
						</div>
					) : null}

					<DemoFileRow />
				</CardContent>
			</Card>
		</div>
	)
}
