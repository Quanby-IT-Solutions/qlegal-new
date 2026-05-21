"use client"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Label } from "@/core/components/ui/label"
import { Spinner } from "@/core/components/ui/spinner"

import type { PlotFieldsState } from "../lib/fixtures"

interface StepPlotFieldsProps {
	projectRef: string
	plotFields: PlotFieldsState
	plotterOpened: boolean
	isOpeningPlotter: boolean
	isConfirmingPlot: boolean
	error: string | null
	onUpdatePlotFields: (p: Partial<PlotFieldsState>) => void
	onOpenPlotter: () => void
	onContinueAlreadyPlotted: () => void
	onBack: () => void
}

export function StepPlotFields({
	projectRef,
	plotFields,
	plotterOpened,
	isOpeningPlotter,
	isConfirmingPlot,
	error,
	onUpdatePlotFields,
	onOpenPlotter,
	onContinueAlreadyPlotted,
	onBack,
}: StepPlotFieldsProps) {
	const { enpAlreadyPlotted } = plotFields
	const plotBusy = isOpeningPlotter || isConfirmingPlot

	return (
		<Card className="mx-auto max-w-lg">
			<CardHeader>
				<CardTitle>Plot Signature Fields</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				<p className="text-muted-foreground text-sm leading-relaxed">
					For project <span className="text-foreground font-medium">{projectRef}</span>, place
					signature and date fields on the PDF. Open the plotter below, then close that window when
					you are done and confirm plotting is complete—the same flow as during a live session.
				</p>

				<div className="flex flex-col gap-3">
					<Button
						variant={plotterOpened ? "secondary" : "default"}
						onClick={onOpenPlotter}
						disabled={plotBusy || enpAlreadyPlotted}
					>
						{isOpeningPlotter && <Spinner className="mr-2" />}
						{isOpeningPlotter
							? "Opening plotter…"
							: plotterOpened
								? "Re-open plotter"
								: "Plot signature"}
					</Button>

					{plotterOpened && !enpAlreadyPlotted ? (
						<Badge variant="default" className="w-fit">
							Plotter opened — close the window when finished
						</Badge>
					) : null}
				</div>

				<div className="flex items-start gap-2 rounded-md border p-3">
					<Checkbox
						id="qs-enp-already-plotted"
						checked={enpAlreadyPlotted}
						disabled={plotBusy}
						onCheckedChange={checked =>
							onUpdatePlotFields({ enpAlreadyPlotted: checked === true })
						}
					/>
					<div className="space-y-1">
						<Label htmlFor="qs-enp-already-plotted" className="text-sm leading-snug">
							I have already placed signature fields on this document
						</Label>
						<p className="text-muted-foreground text-xs leading-relaxed">
							Check this if plotting was completed earlier. You can continue without opening the
							plotter.
						</p>
					</div>
				</div>

				{error ? (
					<div className="bg-destructive/10 text-destructive rounded-md p-3 text-sm">
						<p>{error}</p>
					</div>
				) : null}

				<div className="flex gap-2">
					<Button variant="outline" onClick={onBack} disabled={plotBusy}>
						Back
					</Button>
					{enpAlreadyPlotted ? (
						<Button
							className="flex-1"
							disabled={plotBusy}
							onClick={onContinueAlreadyPlotted}
						>
							{isConfirmingPlot && <Spinner className="mr-2" />}
							Continue
						</Button>
					) : null}
				</div>
			</CardContent>
		</Card>
	)
}
