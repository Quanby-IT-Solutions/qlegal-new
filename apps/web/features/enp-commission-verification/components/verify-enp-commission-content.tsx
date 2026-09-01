"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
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

function CommissionStatusResult({ result }: { result: VerifyEnpCommissionStatusResponse }) {
	if (!result.found) {
		return (
			<Alert variant="destructive">
				<AlertTitle>{result.headline ?? "Not found"}</AlertTitle>
				<AlertDescription>
					{result.message ??
						"No Electronic Notary Public matches that commission and roll number."}
				</AlertDescription>
			</Alert>
		)
	}

	return (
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
	)
}

export function VerifyEnpCommissionContent() {
	const router = useRouter()
	const searchParams = useSearchParams()
	const commissionFromUrl = searchParams.get("commission")?.trim() ?? ""
	const rollFromUrl = searchParams.get("roll")?.trim() ?? ""
	const [commissionInput, setCommissionInput] = React.useState(commissionFromUrl)
	const [rollInput, setRollInput] = React.useState(rollFromUrl)
	const [loading, setLoading] = React.useState(Boolean(commissionFromUrl && rollFromUrl))
	const [error, setError] = React.useState<string | null>(null)
	const [result, setResult] = React.useState<VerifyEnpCommissionStatusResponse | null>(null)
	const lastFetchedKey = React.useRef<string | null>(null)

	React.useEffect(() => {
		setCommissionInput(commissionFromUrl)
		setRollInput(rollFromUrl)
	}, [commissionFromUrl, rollFromUrl])

	const runLookup = React.useCallback(
		async (commission: string, roll: string, syncUrl = false) => {
			const commissionNo = commission.trim()
			const rollNo = roll.trim()
			if (!commissionNo || !rollNo) {
				setError("Enter both the commission number and roll number.")
				setResult(null)
				return
			}

			setLoading(true)
			setError(null)
			setResult(null)

			try {
				const data = await lookupEnpCommissionStatus({
					commission: commissionNo,
					roll: rollNo,
				})
				lastFetchedKey.current = `${commissionNo}:${rollNo}`
				setResult(data)
				if (syncUrl) {
					const params = new URLSearchParams({ commission: commissionNo, roll: rollNo })
					router.replace(`/verify/enp-commission?${params.toString()}`)
				}
			} catch (err) {
				setResult(null)
				setError(err instanceof Error ? err.message : "Could not load commission status.")
			} finally {
				setLoading(false)
			}
		},
		[router]
	)

	React.useEffect(() => {
		if (!commissionFromUrl || !rollFromUrl) return

		const key = `${commissionFromUrl}:${rollFromUrl}`
		if (lastFetchedKey.current === key) return

		void runLookup(commissionFromUrl, rollFromUrl)
	}, [commissionFromUrl, rollFromUrl, runLookup])

	return (
		<div className="mx-auto max-w-lg space-y-6">
			<div className="space-y-2 text-center">
				<h1 className="text-2xl font-semibold tracking-tight">ENP Commission Status</h1>
				<p className="text-muted-foreground text-sm">
					Verify the Electronic Notary Public commission shown on a notarial seal or certificate.
				</p>
			</div>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Look up commission status</CardTitle>
				</CardHeader>
				<CardContent>
					<form
						className="space-y-4"
						onSubmit={event => {
							event.preventDefault()
							void runLookup(commissionInput, rollInput, true)
						}}
					>
						<div className="space-y-2">
							<Label htmlFor="enp-commission-no">Commission number</Label>
							<Input
								id="enp-commission-no"
								value={commissionInput}
								onChange={event => setCommissionInput(event.target.value)}
								placeholder="Enter commission number"
								autoComplete="off"
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="enp-roll-no">Roll number</Label>
							<Input
								id="enp-roll-no"
								value={rollInput}
								onChange={event => setRollInput(event.target.value)}
								placeholder="Enter roll number"
								autoComplete="off"
							/>
						</div>
						<p className="text-muted-foreground text-xs leading-relaxed">
							Scan the QR code on a notarial seal to fill these automatically, or enter the details
							from the seal or certificate manually.
						</p>
						<Button type="submit" className="w-full" disabled={loading}>
							{loading ? "Checking commission status…" : "Verify commission status"}
						</Button>
					</form>
				</CardContent>
			</Card>

			{error ? (
				<Alert variant="destructive">
					<AlertTitle>Lookup failed</AlertTitle>
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			) : null}

			{result && !loading ? <CommissionStatusResult result={result} /> : null}

			<p className="text-muted-foreground text-center text-xs">
				Verification lookups are rate-limited. If you are unable to verify, please wait a few minutes
				before trying again.
			</p>
		</div>
	)
}
