"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import QRCode from "qrcode"

import { cn } from "@/core/lib/utils"
import { env } from "@/env"

function resolveEnpCommissionVerifyUrl(): string {
	const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")
	return `${base}/verify/enp-commission`
}

/** Render resolution — CSS scales down on smaller breakpoints. */
const QR_RENDER_SIZE = 256

export function PillarsEnpVerifyQr({ className }: { className?: string }) {
	const canvasRef = React.useRef<HTMLCanvasElement>(null)
	const [ready, setReady] = React.useState(false)
	const verifyUrl = resolveEnpCommissionVerifyUrl()

	React.useEffect(() => {
		const canvas = canvasRef.current
		if (!canvas) return
		setReady(false)
		void QRCode.toCanvas(canvas, verifyUrl, {
			width: QR_RENDER_SIZE,
			margin: 1,
			errorCorrectionLevel: "M",
		})
			.then(() => setReady(true))
			.catch(() => setReady(false))
	}, [verifyUrl])

	return (
		<Link
			href={"/verify/enp-commission" as Route}
			className={cn(
				"group inline-flex shrink-0 flex-col items-center gap-2 transition-opacity hover:opacity-90",
				className
			)}
			aria-label="Scan QR code to verify ENP commission status"
		>
			<canvas
				ref={canvasRef}
				className={cn(
					"size-28 rounded-sm sm:size-32 lg:size-36",
					ready ? "opacity-100" : "opacity-40"
				)}
				aria-hidden
			/>
			<span className="bg-foreground text-background px-3 py-1 text-[0.65rem] font-bold tracking-[0.2em] uppercase sm:text-xs">
				Verify ENP-Commision
			</span>
		</Link>
	)
}
