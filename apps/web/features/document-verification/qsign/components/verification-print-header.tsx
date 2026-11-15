"use client"

import * as React from "react"
import QRCode from "qrcode"

import { brand } from "@/core/brand/brand"

import { formatManilaDateTime } from "../lib/format"
import { officialVerifyUrl } from "./verification-ui"

/**
 * Print-only header for the verification result: brand, the official verify URL with its
 * QR (so a paper copy can be re-checked), the print time and the session ID. Hidden on screen.
 */
export function VerificationPrintHeader({ code, sessionId }: { code: string; sessionId: string }) {
	const url = officialVerifyUrl(code)
	const [qr, setQr] = React.useState<string | null>(null)
	const [printedAt, setPrintedAt] = React.useState(() => new Date().toISOString())

	React.useEffect(() => {
		let cancelled = false
		void QRCode.toDataURL(url, { margin: 1, width: 192, errorCorrectionLevel: "M" }).then(
			data => {
				if (!cancelled) setQr(data)
			},
			() => {
				if (!cancelled) setQr(null)
			}
		)
		return () => {
			cancelled = true
		}
	}, [url])

	React.useEffect(() => {
		const stamp = () => setPrintedAt(new Date().toISOString())
		window.addEventListener("beforeprint", stamp)
		return () => window.removeEventListener("beforeprint", stamp)
	}, [])

	return (
		<div className="hidden border-b pb-4 text-black print:flex print:items-start print:justify-between print:gap-6">
			<div className="flex min-w-0 flex-col gap-1 text-xs">
				<p className="text-base font-semibold">{brand.shortName} · Document verification</p>
				<p className="break-all">
					Verify at: <span className="font-mono">{url}</span>
				</p>
				<p>Printed {formatManilaDateTime(printedAt)}</p>
				<p>
					Verification session ID <span className="font-mono">{sessionId}</span>
				</p>
			</div>
			{qr ? (
				// eslint-disable-next-line @next/next/no-img-element -- a data URL, nothing to optimise
				<img src={qr} alt={`QR code for ${url}`} className="size-24 shrink-0" />
			) : null}
		</div>
	)
}
