"use client"

import { EDST_CERTIFICATE_FOOTER, EDST_HEADER, EDST_STAMP_TITLE } from "@repo/contracts"

import { cn } from "@/core/lib/utils"

const STAMP_NAVY = "#0B3A6E"

function formatPhpAmount(amount: number | null | undefined): string {
	if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) return "—"
	return `Php ${amount.toFixed(2)}`
}

function formatAtcCode(atcCode: string | null | undefined): string {
	const trimmed = atcCode?.trim()
	return trimmed ? trimmed : "—"
}

function QrPlaceholder({ seed }: { seed: number }) {
	const cells = 11
	const bits: boolean[] = []
	let x = (seed * 1103515245 + 12345) >>> 0
	for (let i = 0; i < cells * cells; i++) {
		x = (x * 1664525 + 1013904223) >>> 0
		const row = Math.floor(i / cells)
		const col = i % cells
		const finder =
			(row < 3 && col < 3) || (row < 3 && col >= cells - 3) || (row >= cells - 3 && col < 3)
		bits.push(finder ? (row + col) % 2 === 0 : x % 3 !== 0)
	}

	return (
		<svg
			viewBox={`0 0 ${cells} ${cells}`}
			className="size-full"
			aria-hidden
			shapeRendering="crispEdges"
		>
			<rect width={cells} height={cells} fill="#fff" />
			{bits.map((on, i) =>
				on ? (
					<rect key={i} x={i % cells} y={Math.floor(i / cells)} width={1} height={1} fill="#111" />
				) : null
			)}
		</svg>
	)
}

export function EdstGraphicStamp({
	index = 0,
	transactionNo,
	paidAt,
	amountPhp = null,
	atcCode = null,
	className,
}: {
	index?: number
	transactionNo?: string | null
	paidAt?: string | null
	amountPhp?: number | null
	atcCode?: string | null
	className?: string
}) {
	return (
		<div
			className={cn("w-[13.5rem] shrink-0 overflow-hidden border bg-white", className)}
			style={{ borderColor: STAMP_NAVY }}
		>
			<div
				className="px-2 py-1 text-center text-[0.625rem] font-bold tracking-wide text-white uppercase"
				style={{ backgroundColor: STAMP_NAVY }}
			>
				{EDST_STAMP_TITLE}
			</div>
			<div className="flex gap-2 p-2">
				<div className="size-14 shrink-0 border border-neutral-300 p-0.5">
					<QrPlaceholder seed={index + 17} />
				</div>
				<div className="min-w-0 text-[0.625rem] leading-snug text-neutral-900">
					<p className="text-xs font-bold" style={{ color: STAMP_NAVY }}>
						{typeof amountPhp === "number" && amountPhp > 0 ? `PHP ${amountPhp.toFixed(2)}` : "—"}
					</p>
					<p className="truncate font-mono">{transactionNo?.trim() || "—"}</p>
					<p className="truncate font-mono">{paidAt?.trim() || "—"}</p>
					<p className="font-mono">{formatAtcCode(atcCode)}</p>
				</div>
			</div>
			<p
				className="border-t px-2 py-1 text-center text-[0.5rem] leading-tight tracking-wide uppercase"
				style={{ borderColor: STAMP_NAVY, color: STAMP_NAVY }}
			>
				{EDST_CERTIFICATE_FOOTER}
			</p>
		</div>
	)
}

export function EdstTextStamp({
	documentType,
	transactionNo,
	paidAt,
	amountPhp = null,
	atcCode = null,
	className,
}: {
	documentType?: string | null
	transactionNo?: string | null
	paidAt?: string | null
	amountPhp?: number | null
	atcCode?: string | null
	className?: string
}) {
	const rows = [
		["Amount Paid:", formatPhpAmount(amountPhp)],
		["Transaction No.:", transactionNo?.trim() || "—"],
		["Date & Time of Payment:", paidAt?.trim() || "—"],
		["ATC Code:", formatAtcCode(atcCode)],
		["Document Type:", documentType?.trim() || "—"],
	] as const

	return (
		<div className={cn("bg-white px-3 py-2 text-neutral-900", className)}>
			<p className="mb-2 text-center text-sm font-bold tracking-wide">{EDST_HEADER}</p>
			<dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-xs">
				{rows.map(([label, value]) => (
					<div key={label} className="contents">
						<dt>{label}</dt>
						<dd className="min-w-0 truncate font-medium">{value}</dd>
					</div>
				))}
			</dl>
		</div>
	)
}
