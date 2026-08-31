"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import QRCode from "qrcode"

import { cn } from "@/core/lib/utils"
import { env } from "@/env"

function resolveLoginUrl(): string {
	const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")
	return `${base}/login`
}

/** Render resolution — CSS scales down on smaller breakpoints. */
const QR_RENDER_SIZE = 256

export function HeroLoginQr({ className }: { className?: string }) {
	const canvasRef = React.useRef<HTMLCanvasElement>(null)
	const [ready, setReady] = React.useState(false)
	const loginUrl = resolveLoginUrl()

	React.useEffect(() => {
		const canvas = canvasRef.current
		if (!canvas) return
		setReady(false)
		void QRCode.toCanvas(canvas, loginUrl, {
			width: QR_RENDER_SIZE,
			margin: 1,
			errorCorrectionLevel: "M",
		})
			.then(() => setReady(true))
			.catch(() => setReady(false))
	}, [loginUrl])

	return (
		<Link
			href={"/login" as Route}
			className={cn(
				"group border-border/60 bg-background/90 hover:border-primary/40 inline-flex shrink-0 flex-col items-center gap-2 rounded-2xl border p-3 shadow-sm backdrop-blur-sm transition-colors sm:p-4",
				className
			)}
			aria-label="Scan QR code to create a free account"
		>
			<canvas
				ref={canvasRef}
				className={cn(
					"size-40 rounded-lg sm:size-44 md:size-48 lg:size-52 xl:size-56",
					ready ? "opacity-100" : "opacity-40"
				)}
				aria-hidden
			/>
			<span className="text-muted-foreground group-hover:text-primary text-[0.7rem] font-semibold tracking-wide sm:text-xs">
				Free Account
			</span>
		</Link>
	)
}
