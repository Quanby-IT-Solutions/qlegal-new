"use client"

import * as React from "react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Label } from "@/core/components/ui/label"

import type { FixtureFailure, PlotFieldsState } from "../lib/fixtures"

interface StepPlotFieldsProps {
	plotFields: PlotFieldsState
	isLoading: boolean
	fixtureFailure: FixtureFailure
	onUpdate: (p: Partial<PlotFieldsState>) => void
	onSubmit: () => void
	onBack: () => void
}

export function StepPlotFields({
	plotFields,
	fixtureFailure,
	onUpdate,
	onSubmit,
	onBack,
}: StepPlotFieldsProps) {
	const [plotterLoading, setPlotterLoading] = React.useState(false)
	const isBlocked = fixtureFailure === "plotter_blocked"

	function handleOpenPlotter() {
		setPlotterLoading(true)
		setTimeout(() => {
			setPlotterLoading(false)
			if (isBlocked) return
			onUpdate({ plotterOpened: true })
		}, 700)
	}

	const canSubmit = plotFields.confirmed && plotFields.plotterOpened

	return (
		<Card className="mx-auto max-w-lg">
			<CardHeader>
				<CardTitle>Plot Signature Fields</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				<p className="text-muted-foreground text-sm">
					Open the plotter to position signature and date fields on the uploaded PDF.
				</p>

				<div className="flex flex-col gap-3">
					<Button
						variant={plotFields.plotterOpened ? "secondary" : "default"}
						onClick={handleOpenPlotter}
						disabled={plotterLoading}
					>
						{plotterLoading
							? "Opening plotter…"
							: plotFields.plotterOpened
								? "Re-open Plotter"
								: "Open Plotter"}
					</Button>

					{plotFields.plotterOpened && (
						<Badge variant="default" className="w-fit">
							Plotter opened
						</Badge>
					)}

					{isBlocked && !plotFields.plotterOpened && (
						<div className="bg-destructive/10 text-destructive rounded-md p-3 text-sm">
							<p>Plotter is blocked. Try opening again or confirm below once complete.</p>
							<Button
								className="mt-2"
								size="sm"
								variant="outline"
								onClick={() => onUpdate({ plotterOpened: true })}
							>
								I completed plotting
							</Button>
						</div>
					)}
				</div>

				<div className="flex items-center gap-2">
					<Checkbox
						id="qs-plot-confirm"
						checked={plotFields.confirmed}
						onCheckedChange={checked => onUpdate({ confirmed: checked === true })}
					/>
					<Label htmlFor="qs-plot-confirm" className="text-sm">
						I confirm all fields are placed correctly
					</Label>
				</div>

				<div className="flex gap-2">
					<Button variant="outline" onClick={onBack}>
						Back
					</Button>
					<Button className="flex-1" disabled={!canSubmit} onClick={onSubmit}>
						Continue
					</Button>
				</div>
			</CardContent>
		</Card>
	)
}
