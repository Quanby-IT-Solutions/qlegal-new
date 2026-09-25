"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { QrCodeIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import QRCode from "qrcode"

import { cn } from "@/core/lib/utils"
import { env } from "@/env"

function resolveLoginUrl(): string {
	const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")
	return `${base}/login`
}

const QR_DISPLAY_SIZE = 128

export function HeroLoginQr({
	className,
	compact = false,
}: {
	className?: string
	compact?: boolean
}) {
	const [dataUrl, setDataUrl] = React.useState<string | null>(null)
	const [failed, setFailed] = React.useState(false)
	const loginUrl = resolveLoginUrl()

	React.useEffect(() => {
		let cancelled = false
		setDataUrl(null)
		setFailed(false)

		void QRCode.toDataURL(loginUrl, {
			width: QR_DISPLAY_SIZE * 2,
			margin: 1,
			color: {
				dark: "#1a1025",
				light: "#ffffff",
			},
			errorCorrectionLevel: "M",
		})
			.then(url => {
				if (!cancelled) setDataUrl(url)
			})
			.catch(() => {
				if (!cancelled) setFailed(true)
			})

		return () => {
			cancelled = true
		}
	}, [loginUrl])

	const qrImage = (
		<div
			className={cn(
				"bg-background ring-border/60 flex shrink-0 items-center justify-center rounded-xl p-2 shadow-inner ring-1",
				compact ? "size-24" : "size-28 sm:size-32"
			)}
		>
			{dataUrl ? (
				<img
					src={dataUrl}
					alt=""
					width={QR_DISPLAY_SIZE}
					height={QR_DISPLAY_SIZE}
					className="size-full rounded-md"
					aria-hidden
				/>
			) : (
				<div
					className={cn(
						"bg-muted size-full rounded-md",
						failed ? "opacity-100" : "animate-pulse opacity-60"
					)}
					aria-hidden
				/>
			)}
		</div>
	)

	const copy = (
		<div className={cn("min-w-0", compact ? "text-left" : "text-center sm:text-left")}>
			<div
				className={cn(
					"text-primary mb-1 flex items-center gap-1.5 text-[0.65rem] font-semibold tracking-[0.16em] uppercase",
					!compact && "justify-center sm:justify-start"
				)}
			>
				<HugeiconsIcon icon={QrCodeIcon} strokeWidth={2} className="size-3.5" aria-hidden />
				Quick sign-up
			</div>
			<p className="text-foreground text-sm font-semibold sm:text-base">
				Scan the QR code with your phone camera
			</p>
			<p className="text-muted-foreground mt-0.5 text-xs leading-relaxed sm:text-sm">
				{failed ? "Tap here to open the login page instead." : "Free Account"}
			</p>
		</div>
	)

	return (
		<Link
			href={"/login" as Route}
			className={cn(
				"group border-border/70 bg-card/85 hover:border-primary/35 hover:shadow-primary/10 relative flex max-w-full min-w-0 overflow-hidden rounded-2xl border shadow-md ring-1 ring-black/5 backdrop-blur-md transition-[border-color,box-shadow,transform] hover:shadow-lg active:scale-[0.99]",
				compact
					? "flex-row items-center gap-3.5 p-3.5 sm:gap-4 sm:p-4"
					: "flex-col items-center gap-3 p-4 sm:flex-row sm:items-center sm:gap-5 sm:p-5",
				className
			)}
			aria-label="Scan QR code to create a free account"
		>
			<div
				className="pointer-events-none absolute inset-0 bg-linear-to-br from-[rgb(91,26,128)]/6 via-transparent to-[rgb(233,30,140)]/8 opacity-0 transition-opacity group-hover:opacity-100"
				aria-hidden
			/>
			{qrImage}
			{copy}
		</Link>
	)
}
