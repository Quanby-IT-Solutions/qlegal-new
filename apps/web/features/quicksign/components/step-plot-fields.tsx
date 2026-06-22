"use client"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Spinner } from "@/core/components/ui/spinner"

interface StepPlotFieldsProps {
	projectRef: string
	plotterOpened: boolean
	isOpeningPlotter: boolean
	isConfirmingPlot: boolean
	error: string | null
	onOpenPlotter: () => void
	onManualConfirm: () => void
	reviewDocumentTitle?: string
	reviewSignerName?: string
	reviewSignerEmail?: string
}

export function StepPlotFields({
	projectRef,
	plotterOpened,
	isOpeningPlotter,
	isConfirmingPlot,
	error,
	onOpenPlotter,
	onManualConfirm,
	reviewDocumentTitle,
	reviewSignerName,
	reviewSignerEmail,
}: StepPlotFieldsProps) {
	const plotBusy = isOpeningPlotter || isConfirmingPlot
	const fromReview = Boolean(reviewDocumentTitle)

	return (
		<Card className="mx-auto max-w-lg">
			<CardHeader>
				<CardTitle>Plot Signature Fields</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				{fromReview ? (
					<div className="bg-muted/40 space-y-2 rounded-lg border p-3 text-sm">
						<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
							From document review
						</p>
						<div className="space-y-1">
							<p>
								<span className="text-muted-foreground">Document: </span>
								<span className="font-medium">{reviewDocumentTitle}</span>
							</p>
							<p>
								<span className="text-muted-foreground">Signer: </span>
								<span className="font-medium">{reviewSignerName}</span>
								{reviewSignerEmail ? (
									<span className="text-muted-foreground"> ({reviewSignerEmail})</span>
								) : null}
							</p>
						</div>
					</div>
				) : null}

				<p className="text-muted-foreground text-sm leading-relaxed">
					{fromReview ? (
						<>
							The principal&apos;s document and signer were set during document review. For project{" "}
							<span className="text-foreground font-medium">{projectRef}</span>, open the plotter
							and place signature and date fields on the PDF. Close that window when you are done,
							then confirm plotting is complete.
						</>
					) : (
						<>
							For project <span className="text-foreground font-medium">{projectRef}</span>, place
							signature and date fields on the PDF. Open the plotter below, then close that window
							when you are done and confirm plotting is complete—the same flow as during a live
							session.
						</>
					)}
				</p>
				<div className="flex flex-col gap-3">
					<Button
						variant={plotterOpened ? "secondary" : "default"}
						onClick={onOpenPlotter}
						disabled={plotBusy}
					>
						{isOpeningPlotter && <Spinner className="mr-2" />}
						{isOpeningPlotter
							? "Opening plotter…"
							: plotterOpened
								? "Re-open plotter"
								: "Plot signature"}
					</Button>

					{plotterOpened ? (
						<>
							<Badge variant="default" className="w-fit">
								Plotter opened — close the window when finished
							</Badge>
							<Button variant="default" onClick={onManualConfirm} disabled={plotBusy}>
								I&apos;ve finished plotting
							</Button>
						</>
					) : null}
				</div>

				{error ? (
					<div className="bg-destructive/10 text-destructive rounded-md p-3 text-sm">
						<p>{error}</p>
					</div>
				) : null}
			</CardContent>
		</Card>
	)
}
