"use client"

import * as React from "react"

import type { EnpCommissionApplication } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"

import { CommissionHearingDenyDialog } from "./commission-hearing-deny-dialog"
import { CommissionHearingGrantDialog } from "./commission-hearing-grant-dialog"

export function CommissionHearingDecisionPanel({
	application,
}: {
	application: EnpCommissionApplication
}) {
	const [grantOpen, setGrantOpen] = React.useState(false)
	const [denyOpen, setDenyOpen] = React.useState(false)
	const decided = application.status === "approved" || application.status === "rejected"
	const hearingEnded = application.hearingStatus === "ended"
	const canDecide = hearingEnded

	if (decided) return null

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">Decision</CardTitle>
				<p className="text-muted-foreground text-sm">
					{canDecide
						? "The summary hearing has ended. Grant or deny accreditation for this application."
						: application.hearingStatus === "in_session"
							? "Finish and end the summary hearing before granting or denying this application."
							: application.hearingStatus === "scheduled"
								? "Complete the scheduled summary hearing before granting or denying this application."
								: "Schedule and complete a summary hearing before granting or denying this application."}
				</p>
			</CardHeader>
			<CardContent>
				<div className="flex flex-wrap gap-2">
					<Button type="button" disabled={!canDecide} onClick={() => setGrantOpen(true)}>
						Grant commission
					</Button>
					<Button
						type="button"
						variant="destructive"
						disabled={!canDecide}
						onClick={() => setDenyOpen(true)}
					>
						Deny application
					</Button>
				</div>
			</CardContent>
			{canDecide ? (
				<>
					<CommissionHearingGrantDialog
						application={application}
						open={grantOpen}
						onOpenChange={setGrantOpen}
					/>
					<CommissionHearingDenyDialog
						application={application}
						open={denyOpen}
						onOpenChange={setDenyOpen}
					/>
				</>
			) : null}
		</Card>
	)
}
