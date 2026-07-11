"use client"

import * as React from "react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	getIenLiveDemoSnapshot,
	isPrincipalDemoActive,
	subscribeIenLiveDemo,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { ienLiveDemo } from "@/features/guided-tours/lib/ien-live-demo-data"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

import { IenDemoPreviewBadge } from "./ien-demo-preview-badge"

function useIenLiveDemo() {
	React.useSyncExternalStore(subscribeIenLiveDemo, getIenLiveDemoSnapshot, () => "")
}

export function PrincipalIenLiveDemoPanel() {
	useIenLiveDemo()

	if (!isPrincipalDemoActive()) return null

	return (
		<div className="mb-4">
			<IenDemoPreviewBadge />
			<Card id={tourAnchors.principalDemoCard} size="sm" className="border-primary/30 w-full">
				<CardHeader className="border-b pb-3">
					<div className="flex items-start justify-between gap-2">
						<CardTitle className="text-sm leading-snug">{ienLiveDemo.upload.title}</CardTitle>
						<Badge variant="secondary" className="shrink-0 text-[10px]">
							Quote received
						</Badge>
					</div>
					<CardDescription className="text-xs leading-snug">
						From {ienLiveDemo.upload.enpName} · In-Person · {ienLiveDemo.upload.signingModeLabel}
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-3 pt-4">
					<p className="text-muted-foreground text-xs leading-relaxed">
						Your notary reviewed your upload and sent a quote with proposed visit times. Review the
						fees and pay to confirm your IEN appointment.
					</p>
					<div className="divide-border overflow-hidden rounded-lg border">
						<div className="flex items-center gap-3 px-3 py-2.5 text-xs">
							<div className="min-w-0 flex-1">
								<p className="truncate font-medium">{ienLiveDemo.upload.fileName}</p>
								<p className="text-muted-foreground mt-0.5">{ienLiveDemo.upload.fileSizeLabel}</p>
							</div>
							<p className="shrink-0 font-medium">
								₱{ienLiveDemo.quote.feePhp.toLocaleString("en-PH")}
							</p>
						</div>
					</div>
					{ienLiveDemo.quote.notes ? (
						<div className="bg-muted/50 rounded-lg p-3 text-xs">
							<p className="text-muted-foreground mb-1 font-medium">Notary notes</p>
							<p>{ienLiveDemo.quote.notes}</p>
						</div>
					) : null}
				</CardContent>
				<CardFooter className="flex flex-wrap gap-2 border-t">
					<Button type="button" size="sm" variant="outline">
						Cancel
					</Button>
					<Button type="button" id={tourAnchors.principalReviewQuoteBtn} size="sm">
						Review quote
					</Button>
				</CardFooter>
			</Card>
		</div>
	)
}
