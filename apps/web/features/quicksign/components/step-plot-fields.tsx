"use client"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Label } from "@/core/components/ui/label"
import { Spinner } from "@/core/components/ui/spinner"

import type { PlotFieldsState } from "../lib/fixtures"

interface StepPlotFieldsProps {
	plotFields: PlotFieldsState
	isLoading: boolean
	error: string | null
	onUpdate: (p: Partial<PlotFieldsState>) => void
	onOpenPlotter: () => void
	onSubmit: () => void
	onBack: () => void
}

export function StepPlotFields({
	plotFields,
	isLoading,
	error,
	onUpdate,
	onOpenPlotter,
	onSubmit,
	onBack,
}: StepPlotFieldsProps) {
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
						onClick={onOpenPlotter}
						disabled={isLoading}
					>
						{isLoading && <Spinner className="mr-2" />}
						{plotFields.plotterOpened ? "Re-open Plotter" : "Open Plotter"}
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
				</div>

				{error && (
					<div className="bg-destructive/10 text-destructive rounded-md p-3 text-sm">
						<p>{error}</p>
					</div>
				)}

				<div className="flex items-center gap-2">
					<Checkbox
						id="qs-plot-confirm"
						checked={plotFields.confirmed}
						onCheckedChange={(checked) => onUpdate({ confirmed: checked === true })}
						onCheckedChange={checked => onUpdate({ confirmed: checked === true })}
					/>
					<Label htmlFor="qs-plot-confirm" className="text-sm">
						I confirm all fields are placed correctly
					</Label>
				</div>

				<div className="flex gap-2">
					<Button variant="outline" onClick={onBack} disabled={isLoading}>
						Back
					</Button>
					<Button className="flex-1" disabled={!canSubmit || isLoading} onClick={onSubmit}>
						{isLoading && <Spinner className="mr-2" />}
						Continue
					</Button>
				</div>
			</CardContent>
		</Card>
	)
}
