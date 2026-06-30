"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Separator } from "@/core/components/ui/separator"

import {
	lookupEnpCommissionStatus,
	type VerifyEnpCommissionStatusResponse,
} from "../lib/lookup-enp-commission-status"

const STATUS_BADGE: Record<
	NonNullable<VerifyEnpCommissionStatusResponse["commissionRecordStatus"]>,
	"default" | "secondary" | "destructive"
> = {
	active: "default",
	expired: "destructive",
	suspended: "destructive",
}

export function VerifyEnpCommissionContent() {
	const searchParams = useSearchParams()
	const commission = searchParams.get("commission")?.trim() ?? ""
	const roll = searchParams.get("roll")?.trim() ?? ""
	const [loading, setLoading] = React.useState(Boolean(commission && roll))
	const [error, setError] = React.useState<string | null>(null)
	const [result, setResult] = React.useState<VerifyEnpCommissionStatusResponse | null>(null)

	React.useEffect(() => {
		if (!commission || !roll) {
			setLoading(false)
			setResult(null)
			setError(null)
			return
		}

		let cancelled = false
		setLoading(true)
		setError(null)
		void lookupEnpCommissionStatus({ commission, roll })
			.then(data => {
				if (!cancelled) setResult(data)
			})
			.catch(err => {
				if (!cancelled) {
					setResult(null)
					setError(err instanceof Error ? err.message : "Could not load commission status.")
				}
			})
			.finally(() => {
				if (!cancelled) setLoading(false)
			})

		return () => {
			cancelled = true
		}
	}, [commission, roll])

	return (
		<div className="mx-auto max-w-lg space-y-6">
			<div className="space-y-2 text-center">
				<h1 className="text-2xl font-semibold tracking-tight">ENP Commission Status</h1>
				<p className="text-muted-foreground text-sm">
					Verify the Electronic Notary Public commission shown on a notarial seal or certificate.
				</p>
			</div>

			{!commission || !roll ? (
				<Alert>
					<AlertTitle>Missing details</AlertTitle>
					<AlertDescription>
						Scan the QR code on the notarial seal, or open a link that includes commission and
						roll number parameters.
					</AlertDescription>
				</Alert>
			) : null}

			{loading ? (
				<p className="text-muted-foreground text-center text-sm">Loading commission status…</p>
			) : null}

			{error ? (
				<Alert variant="destructive">
					<AlertTitle>Lookup failed</AlertTitle>
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			) : null}

			{result && !loading ? (
				result.found ? (
					<Card>
						<CardHeader>
							<CardTitle className="flex flex-wrap items-center gap-2 text-sm">
								{result.headline ?? "Commission status"}
								{result.commissionRecordStatus ? (
									<Badge variant={STATUS_BADGE[result.commissionRecordStatus]}>
										{result.commissionRecordStatus}
									</Badge>
								) : null}
							</CardTitle>
						</CardHeader>
						<CardContent className="space-y-4">
							{result.message ? (
								<p className="text-muted-foreground text-sm leading-relaxed">{result.message}</p>
							) : null}
							<div className="grid gap-3 text-sm">
								<div className="flex justify-between gap-4">
									<span className="text-muted-foreground shrink-0">ENP</span>
									<span className="text-right font-medium">{result.enpName}</span>
								</div>
								<Separator />
								<div className="flex justify-between gap-4">
									<span className="text-muted-foreground shrink-0">Commission no.</span>
									<span className="font-mono">{result.commissionNo}</span>
								</div>
								<Separator />
								<div className="flex justify-between gap-4">
									<span className="text-muted-foreground shrink-0">Roll no.</span>
									<span className="font-mono">{result.rollNo}</span>
								</div>
								{result.commissionValidUntil ? (
									<>
										<Separator />
										<div className="flex justify-between gap-4">
											<span className="text-muted-foreground shrink-0">Valid until</span>
											<span>{result.commissionValidUntil}</span>
										</div>
									</>
								) : null}
								{result.scCommissionStatus ? (
									<>
										<Separator />
										<div className="flex justify-between gap-4">
											<span className="text-muted-foreground shrink-0">SC registry</span>
											<span className="text-right capitalize">{result.scCommissionStatus}</span>
										</div>
									</>
								) : null}
							</div>
						</CardContent>
					</Card>
				) : (
					<Alert variant="destructive">
						<AlertTitle>{result.headline ?? "Not found"}</AlertTitle>
						<AlertDescription>
							{result.message ??
								"No Electronic Notary Public matches that commission and roll number."}
						</AlertDescription>
					</Alert>
				)
			) : null}

			<p className="text-muted-foreground text-center text-xs">
				Verification lookups are rate-limited. If you are unable to verify, please wait a few
				minutes before trying again.
			</p>
		</div>
	)
}
