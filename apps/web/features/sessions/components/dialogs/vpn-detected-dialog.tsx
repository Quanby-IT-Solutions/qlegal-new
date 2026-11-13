"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { Alert02FreeIcons, ShieldFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { VerifyLocationResult } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { useDisputeVpnBlock } from "@/features/sessions/api/location-verification.hooks"
import { getVpnBlockReasonCopy } from "@/features/sessions/lib/vpn-block-ui"

interface VpnDetectedDialogProps {
	open: boolean
	/** Enables the "this isn't a VPN" report action when provided. */
	appointmentId?: string
	verificationResult?: VerifyLocationResult | null
	ipInfo?: {
		isp?: string
		org?: string
		country?: string
	} | null
	onRetry?: () => void
	isRetrying?: boolean
	/** When VPN check could not complete (often VPN still on). */
	checkInconclusive?: boolean
}

export function VpnDetectedDialog({
	open,
	appointmentId,
	verificationResult,
	ipInfo,
	onRetry,
	isRetrying = false,
	checkInconclusive = false,
}: VpnDetectedDialogProps) {
	const router = useRouter()
	const dispute = useDisputeVpnBlock()
	const [disputeMessage, setDisputeMessage] = React.useState<string | null>(null)

	function handleDispute() {
		if (!appointmentId) return
		dispute.mutate(
			{ appointmentId },
			{
				onSuccess: result => setDisputeMessage(result.message),
				onError: () =>
					setDisputeMessage(
						"We could not log this automatically. Please contact support with the network details above."
					),
			}
		)
	}

	function handleGoBack() {
		router.push("/appointments" as Route)
	}

	const reasonCopy = getVpnBlockReasonCopy({ result: verificationResult, ipInfo })
	const gpsHardBlock =
		verificationResult?.debugInfo?.errorCode === "VPN_CONFIRMED_OUTSIDE_COUNTRY" ||
		verificationResult?.debugInfo?.errorCode === "VPN_CONFIRMED_GPS_UNAVAILABLE"
	const title = checkInconclusive
		? "We couldn't finish the network check"
		: gpsHardBlock
			? reasonCopy.title
			: "We couldn't match your network to your location"
	const lead = checkInconclusive
		? "We couldn't confirm your location from your network. Turn off any VPN or private relay, then try again."
		: gpsHardBlock
			? reasonCopy.description
			: "Your network and your device location don't agree. Turn off any VPN or private relay, then try again. If you aren't using one, tell us and we'll look into it."
	const why = gpsHardBlock
		? "Philippine notarization needs a device location inside the Philippines. Entry stays blocked when that location is outside the country, or when we can't get a location and this network is a confirmed VPN or TOR exit."
		: "Philippine notarization needs a location we can confirm. A VPN, proxy, or private relay can make your network look like a different place than your device. Turn it off, or use the report option if you aren't using one."

	return (
		<Dialog open={open}>
			<DialogContent className="sm:max-w-md" showCloseButton={false}>
				<DialogHeader className="text-center sm:text-center">
					<div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/20">
						<HugeiconsIcon
							icon={ShieldFreeIcons}
							className="size-8 text-red-600 dark:text-red-500"
							strokeWidth={2}
						/>
					</div>
					<DialogTitle className="text-xl">{title}</DialogTitle>
					<DialogDescription className="text-center">{lead}</DialogDescription>
				</DialogHeader>

				<div className="space-y-4 py-4">
					<div className="rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-800 dark:bg-red-950/30">
						<div className="flex items-start gap-3">
							<HugeiconsIcon
								icon={Alert02FreeIcons}
								className="mt-0.5 size-5 shrink-0 text-red-600 dark:text-red-500"
								strokeWidth={2}
							/>
							<div className="space-y-1">
								<p className="text-sm font-medium text-red-800 dark:text-red-200">Why we check</p>
								<p className="text-sm text-red-700 dark:text-red-300">{why}</p>
							</div>
						</div>
					</div>

					{gpsHardBlock ? null : (
						<div className="border-border bg-muted/40 rounded-lg border p-4">
							<p className="mb-1 text-sm font-medium">{reasonCopy.title}</p>
							<p className="text-muted-foreground text-sm">{reasonCopy.description}</p>
						</div>
					)}

					{ipInfo && (ipInfo.isp ?? ipInfo.org) && (
						<div className="bg-muted/50 rounded-lg p-3">
							<p className="text-muted-foreground mb-1 text-xs font-medium uppercase tracking-wide">
								Network we saw
							</p>
							<p className="text-sm font-medium">{ipInfo.org ?? ipInfo.isp}</p>
							{ipInfo.country && <p className="text-muted-foreground text-xs">{ipInfo.country}</p>}
						</div>
					)}

					<div className="text-muted-foreground space-y-2 text-sm">
						<p className="font-medium">What you can do:</p>
						<ol className="ml-4 list-decimal space-y-1">
							<li>
								Turn off any VPN, proxy, or private relay, including iCloud Private Relay or
								Cloudflare WARP
							</li>
							<li>Disable browser extensions that route traffic through a proxy</li>
							<li>Tap &quot;Try again&quot;, or report this if you aren&apos;t using one</li>
						</ol>
					</div>
				</div>

				<DialogFooter className="flex-col gap-2 sm:flex-col">
					{onRetry ? (
						<Button type="button" className="w-full" disabled={isRetrying} onClick={onRetry}>
							{isRetrying ? "Checking connection…" : "Try again"}
						</Button>
					) : null}
					<Button
						type="button"
						variant={onRetry ? "outline" : "default"}
						className="w-full"
						onClick={handleGoBack}
					>
						Go Back to Appointments
					</Button>
					{appointmentId && !disputeMessage ? (
						<Button
							type="button"
							variant="ghost"
							className="w-full"
							disabled={dispute.isPending}
							onClick={handleDispute}
						>
							{dispute.isPending ? "Reporting…" : "This doesn't look right — report this"}
						</Button>
					) : null}
					{disputeMessage ? (
						<p className="text-muted-foreground text-center text-xs">{disputeMessage}</p>
					) : (
						<p className="text-muted-foreground text-center text-xs">
							{appointmentId
								? "On mobile data, or not using a VPN? Report it and support will follow up."
								: "If this doesn't look right, please contact support."}
						</p>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
