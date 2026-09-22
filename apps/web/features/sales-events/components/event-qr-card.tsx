"use client"

import * as React from "react"
import { Copy01Icon, Download01Icon, QrCodeIcon, RefreshIcon, Unlink01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import QRCode from "qrcode"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { MeetingPaymentQrCanvas } from "@/features/appointments/components/meeting/meeting-payment-qr"
import {
	useCreateSalesEventQrMutation,
	useRevokeSalesEventQrMutation,
	type SalesEventDetail,
} from "@/features/sales-events/api/sales-events.hooks"

function slugifyFilePart(value: string): string {
	return (
		value
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "")
			.slice(0, 48) || "event"
	)
}

async function downloadQrPng(url: string, eventName: string): Promise<void> {
	const dataUrl = await QRCode.toDataURL(url.trim(), {
		width: 512,
		margin: 2,
		errorCorrectionLevel: "H",
		type: "image/png",
	})
	const link = document.createElement("a")
	link.href = dataUrl
	link.download = `qlegal-event-${slugifyFilePart(eventName)}.png`
	link.rel = "noopener"
	document.body.appendChild(link)
	link.click()
	link.remove()
}

export function EventQrCard({ event }: { event: SalesEventDetail }) {
	const createQr = useCreateSalesEventQrMutation()
	const revokeQr = useRevokeSalesEventQrMutation()
	const [qrUrl, setQrUrl] = React.useState("")
	const [downloading, setDownloading] = React.useState(false)
	const locked = event.status === "ended" || event.status === "archived"
	const hasActiveQr = Boolean(event.activeQrCode)
	const generateLabel = hasActiveQr ? "Regenerate QR" : "Generate QR"

	async function generateQr() {
		if (locked) return
		try {
			const result = await createQr.mutateAsync({ id: event.id })
			setQrUrl(result.url)
			toast.success("Event QR generated")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not generate QR")
		}
	}

	async function revokeActiveQr() {
		if (locked || !hasActiveQr) return
		try {
			await revokeQr.mutateAsync({ id: event.id })
			setQrUrl("")
			toast.success("Event QR revoked")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not revoke QR")
		}
	}

	async function copyLink() {
		if (!qrUrl) return
		try {
			await navigator.clipboard.writeText(qrUrl)
			toast.success("Event QR link copied")
		} catch {
			toast.error("Could not copy link")
		}
	}

	async function downloadQr() {
		if (!qrUrl || downloading) return
		setDownloading(true)
		try {
			await downloadQrPng(qrUrl, event.name)
			toast.success("Event QR saved")
		} catch {
			toast.error("Could not download QR")
		} finally {
			setDownloading(false)
		}
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>Event QR</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="flex flex-wrap gap-2">
					<Button
						type="button"
						onClick={() => void generateQr()}
						disabled={locked || createQr.isPending}
					>
						<HugeiconsIcon icon={hasActiveQr ? RefreshIcon : QrCodeIcon} className="size-4" />
						{generateLabel}
					</Button>
					<Button
						type="button"
						variant="outline"
						onClick={() => void revokeActiveQr()}
						disabled={locked || !hasActiveQr || revokeQr.isPending}
					>
						<HugeiconsIcon icon={Unlink01Icon} className="size-4" />
						Revoke QR
					</Button>
				</div>

				{locked ? (
					<p className="text-muted-foreground text-sm">
						QR actions are disabled once an event is ended or archived.
					</p>
				) : null}

				{qrUrl ? (
					<div className="grid gap-4 lg:grid-cols-[auto_1fr] lg:items-center">
						<MeetingPaymentQrCanvas
							payload={qrUrl}
							label={`QR sign-in for ${event.name}`}
							width={180}
						/>
						<div className="min-w-0 space-y-3">
							<div className="space-y-2">
								<Label htmlFor="sales-event-qr-url">Public QR link</Label>
								<Input
									id="sales-event-qr-url"
									readOnly
									value={qrUrl}
									className="font-mono text-xs"
								/>
							</div>
							<div className="flex flex-wrap gap-2">
								<Button type="button" variant="outline" onClick={() => void copyLink()}>
									<HugeiconsIcon icon={Copy01Icon} className="size-4" />
									Copy link
								</Button>
								<Button
									type="button"
									variant="outline"
									onClick={() => void downloadQr()}
									disabled={downloading}
								>
									<HugeiconsIcon icon={Download01Icon} className="size-4" />
									Download QR
								</Button>
							</div>
						</div>
					</div>
				) : (
					<p className="text-muted-foreground text-sm">
						{hasActiveQr
							? "An active QR exists. Regenerate to reveal a fresh public URL."
							: "Generate a QR when the booth is ready to display it."}
					</p>
				)}
			</CardContent>
		</Card>
	)
}
