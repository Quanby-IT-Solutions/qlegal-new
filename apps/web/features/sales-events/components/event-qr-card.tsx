"use client"

import * as React from "react"
import {
	Copy01Icon,
	Download01Icon,
	QrCodeIcon,
	RefreshIcon,
	Unlink01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import QRCode from "qrcode"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Separator } from "@/core/components/ui/separator"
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

async function downloadQrSvg(url: string, eventName: string): Promise<void> {
	const svg = await QRCode.toString(url.trim(), {
		type: "svg",
		margin: 2,
		errorCorrectionLevel: "H",
	})
	const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" })
	const objectUrl = URL.createObjectURL(blob)
	const link = document.createElement("a")
	link.href = objectUrl
	link.download = `qlegal-event-${slugifyFilePart(eventName)}.svg`
	link.rel = "noopener"
	document.body.appendChild(link)
	link.click()
	link.remove()
	URL.revokeObjectURL(objectUrl)
}

export function EventQrCard({ event }: { event: SalesEventDetail }) {
	const createQr = useCreateSalesEventQrMutation()
	const revokeQr = useRevokeSalesEventQrMutation()
	const [generatedQrUrl, setGeneratedQrUrl] = React.useState("")
	const [downloading, setDownloading] = React.useState<"png" | "svg" | null>(null)
	const qrUrl = generatedQrUrl || event.activeQrCode?.url || ""
	const locked = event.status === "ended" || event.status === "archived"
	const hasActiveQr = Boolean(event.activeQrCode)
	const generateLabel = hasActiveQr ? "Regenerate" : "Generate QR"
	const previousEventIdRef = React.useRef(event.id)

	React.useEffect(() => {
		if (previousEventIdRef.current !== event.id) {
			previousEventIdRef.current = event.id
			setGeneratedQrUrl("")
			return
		}
		if (!event.activeQrCode) {
			setGeneratedQrUrl("")
		}
	}, [event.id, event.activeQrCode])

	async function generateQr() {
		if (locked) return
		try {
			const result = await createQr.mutateAsync({ id: event.id })
			setGeneratedQrUrl(result.url)
			toast.success("Event QR generated")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not generate QR")
		}
	}

	async function revokeActiveQr() {
		if (locked || !hasActiveQr) return
		try {
			await revokeQr.mutateAsync({ id: event.id })
			setGeneratedQrUrl("")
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

	async function downloadQr(format: "png" | "svg") {
		if (!qrUrl || downloading) return
		setDownloading(format)
		try {
			if (format === "png") await downloadQrPng(qrUrl, event.name)
			else await downloadQrSvg(qrUrl, event.name)
			toast.success(`Event QR saved as ${format.toUpperCase()}`)
		} catch {
			toast.error("Could not download QR")
		} finally {
			setDownloading(null)
		}
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>Public event access</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				{qrUrl ? (
					<div className="bg-muted/40 flex justify-center rounded-lg p-4">
						<MeetingPaymentQrCanvas
							payload={qrUrl}
							label={`QR sign-in for ${event.name}`}
							width={180}
						/>
					</div>
				) : (
					<div className="bg-muted/40 text-muted-foreground flex min-h-[180px] items-center justify-center rounded-lg p-4 text-center text-sm">
						{hasActiveQr
							? "An active QR exists. Regenerate to reveal a fresh public URL."
							: "Generate a QR when the booth is ready to display it."}
					</div>
				)}

				<div className="space-y-2">
					<Label
						htmlFor="sales-event-qr-url"
						className="text-muted-foreground text-[0.6875rem] tracking-wide uppercase"
					>
						Public event link
					</Label>
					<div className="flex gap-2">
						<Input
							id="sales-event-qr-url"
							readOnly
							value={qrUrl || "No active public link"}
							className="font-mono text-xs"
						/>
						<Button
							type="button"
							variant="outline"
							size="icon"
							aria-label="Copy link"
							onClick={() => void copyLink()}
							disabled={!qrUrl}
						>
							<HugeiconsIcon icon={Copy01Icon} className="size-4" />
						</Button>
					</div>
				</div>

				<div className="grid grid-cols-2 gap-2">
					<Button
						type="button"
						variant="outline"
						onClick={() => void downloadQr("png")}
						disabled={!qrUrl || downloading !== null}
					>
						<HugeiconsIcon icon={Download01Icon} className="size-4" />
						PNG
					</Button>
					<Button
						type="button"
						variant="outline"
						onClick={() => void downloadQr("svg")}
						disabled={!qrUrl || downloading !== null}
					>
						<HugeiconsIcon icon={Download01Icon} className="size-4" />
						SVG
					</Button>
				</div>

				<Separator />

				<div className="space-y-2">
					<p className="text-muted-foreground text-[0.6875rem] font-medium tracking-wide uppercase">
						Sensitive actions
					</p>
					{locked ? (
						<p className="text-muted-foreground text-sm">
							QR actions are disabled once an event is ended or archived.
						</p>
					) : null}
					<div className="grid grid-cols-2 gap-2">
						<Button
							type="button"
							variant="outline"
							onClick={() => void generateQr()}
							disabled={locked || createQr.isPending}
						>
							<HugeiconsIcon icon={hasActiveQr ? RefreshIcon : QrCodeIcon} className="size-4" />
							{generateLabel}
						</Button>
						<Button
							type="button"
							variant="destructive"
							onClick={() => void revokeActiveQr()}
							disabled={locked || !hasActiveQr || revokeQr.isPending}
						>
							<HugeiconsIcon icon={Unlink01Icon} className="size-4" />
							Revoke QR
						</Button>
					</div>
				</div>
			</CardContent>
		</Card>
	)
}
