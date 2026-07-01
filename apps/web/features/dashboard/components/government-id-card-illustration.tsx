"use client"

import * as React from "react"

import type { UserProfile } from "@repo/contracts"

import { cn } from "@/core/lib/utils"

/** Fixed layout grid — photo + field columns inside the card. */
const L = {
	card: { x: 8, y: 8, w: 404, h: 234, r: 12 },
	headerH: 44,
	bodyTop: 52,
	photo: { x: 24, y: 68, w: 92, h: 112 },
	fieldsX: 132,
	col2X: 288,
	col1W: 148,
	col2W: 104,
	rows: [68, 102, 136, 170, 204] as const,
	labelH: 5,
	valueH: 10,
	labelGap: 5,
} as const

const fieldsFullWidth = L.col1W + (L.col2X - L.fieldsX - L.col1W) + L.col2W

function statusLabel(status: UserProfile["identityStatus"]): string {
	switch (status) {
		case "verified":
			return "Verified"
		case "pending":
			return "In review"
		case "rejected":
			return "Declined"
		case "expired":
			return "Expired"
		default:
			return "Unverified"
	}
}

function PortraitAvatar() {
	return (
		<g aria-hidden transform="translate(0, 4)">
			<path d="M18 78 Q45 62 72 78 L72 98 L18 98 Z" fill="#4b5563" />
			<path d="M32 78 L45 68 L58 78 L58 98 L32 98 Z" fill="#f8fafc" />
			<path d="M42 68 L48 68 L50 98 L40 98 Z" fill="#2563eb" />
			<rect x="40" y="58" width="10" height="12" rx="2" fill="#d4a574" />
			<ellipse cx="45" cy="48" rx="16" ry="18" fill="#d4a574" />
			<path
				d="M29 46 Q30 28 45 26 Q60 28 61 46 Q58 38 45 36 Q32 38 29 46 Z"
				fill="#6b4423"
			/>
		</g>
	)
}

function FieldLabel({ x, y, w }: { x: number; y: number; w: number }) {
	return <rect x={x} y={y} width={w} height={L.labelH} rx="2" fill="#b0b8c4" />
}

function FieldValue({ x, y, w, highlight }: { x: number; y: number; w: number; highlight?: boolean }) {
	return (
		<rect
			x={x}
			y={y}
			width={w}
			height={L.valueH}
			rx="2"
			fill={highlight ? "#ffffff" : "#c4cad4"}
			stroke={highlight ? "#cbd5e1" : "none"}
		/>
	)
}

function FieldRow({
	rowY,
	col1LabelW,
	col2LabelW,
	col1ValueW,
	col2ValueW,
	name,
}: {
	rowY: number
	col1LabelW: number
	col2LabelW: number
	col1ValueW: number
	col2ValueW: number
	name?: string
}) {
	const labelY = rowY
	const valueY = rowY + L.labelH + L.labelGap

	return (
		<g fontFamily="system-ui, sans-serif">
			<FieldLabel x={L.fieldsX} y={labelY} w={col1LabelW} />
			<FieldValue x={L.fieldsX} y={valueY} w={col1ValueW} highlight={Boolean(name)} />
			{name ? (
				<text x={L.fieldsX + 6} y={valueY + 8} fill="#1e293b" fontSize="10" fontWeight="600">
					{name}
				</text>
			) : null}
			{col2LabelW > 0 ? (
				<>
					<FieldLabel x={L.col2X} y={labelY} w={col2LabelW} />
					<FieldValue x={L.col2X} y={valueY} w={col2ValueW} />
				</>
			) : null}
		</g>
	)
}

/** Flat horizontal ID card illustration — decorative, not the user's real ID. */
export function GovernmentIdCardIllustration({
	name,
	status,
	className,
}: {
	name: string
	status: UserProfile["identityStatus"]
	className?: string
}) {
	const uid = React.useId().replace(/:/g, "")
	const displayName = name.length > 22 ? `${name.slice(0, 21)}…` : name
	const badge = statusLabel(status)

	const { card, headerH, bodyTop, photo } = L
	const headerBottom = card.y + headerH

	return (
		<svg
			viewBox="0 0 420 250"
			role="img"
			aria-label={`ID card illustration — ${badge}`}
			className={cn("h-auto w-full max-w-[420px] drop-shadow-md", className)}
		>
			<defs>
				<filter id={`${uid}-shadow`} x="-4%" y="-4%" width="108%" height="108%">
					<feDropShadow dx="0" dy="2" stdDeviation="4" floodOpacity="0.12" />
				</filter>
				<clipPath id={`${uid}-clip`}>
					<rect x={card.x} y={card.y} width={card.w} height={card.h} rx={card.r} />
				</clipPath>
			</defs>

			<g clipPath={`url(#${uid}-clip)`}>
				{/* Card shell */}
				<rect
					x={card.x}
					y={card.y}
					width={card.w}
					height={card.h}
					rx={card.r}
					fill="#f1f5f9"
					filter={`url(#${uid}-shadow)`}
				/>
				<rect
					x={card.x}
					y={card.y}
					width={card.w}
					height={card.h}
					rx={card.r}
					fill="none"
					stroke="#cbd5e1"
				/>

				{/* Blue header — no corner icon */}
				<path
					d={`M${card.x} ${card.y + card.r} Q${card.x} ${card.y} ${card.x + card.r} ${card.y} L${card.x + card.w - card.r} ${card.y} Q${card.x + card.w} ${card.y} ${card.x + card.w} ${card.y + card.r} L${card.x + card.w} ${headerBottom} L${card.x} ${headerBottom} Z`}
					fill="#2563eb"
				/>
				<text
					x={card.x + card.w / 2}
					y={card.y + 30}
					textAnchor="middle"
					fill="#ffffff"
					fontSize="14"
					fontWeight="700"
					letterSpacing="0.12em"
					fontFamily="system-ui, sans-serif"
				>
					ID CARD
				</text>

				{/* Body */}
				<rect
					x={card.x}
					y={bodyTop}
					width={card.w}
					height={card.h - (bodyTop - card.y)}
					fill="#e8eaed"
				/>

				{/* Photo */}
				<rect
					x={photo.x}
					y={photo.y}
					width={photo.w}
					height={photo.h}
					rx="4"
					fill="#ffffff"
					stroke="#cbd5e1"
				/>
				<g transform={`translate(${photo.x + (photo.w - 90) / 2}, ${photo.y})`}>
					<PortraitAvatar />
				</g>

				{/* Signature — centered under photo */}
				<path
					d={`M${photo.x + 8} ${photo.y + photo.h + 16} Q${photo.x + 28} ${photo.y + photo.h + 8} ${photo.x + 44} ${photo.y + photo.h + 16} T${photo.x + 76} ${photo.y + photo.h + 14}`}
					fill="none"
					stroke="#2563eb"
					strokeWidth="2"
					strokeLinecap="round"
					aria-hidden
				/>

				{/* Aligned field grid */}
				<FieldRow
					rowY={L.rows[0]}
					col1LabelW={56}
					col2LabelW={40}
					col1ValueW={L.col1W}
					col2ValueW={L.col2W}
					name={displayName}
				/>
				<FieldRow
					rowY={L.rows[1]}
					col1LabelW={48}
					col2LabelW={36}
					col1ValueW={L.col1W}
					col2ValueW={L.col2W}
				/>
				<FieldRow
					rowY={L.rows[2]}
					col1LabelW={44}
					col2LabelW={32}
					col1ValueW={L.col1W}
					col2ValueW={L.col2W}
				/>
				<FieldRow
					rowY={L.rows[3]}
					col1LabelW={40}
					col2LabelW={0}
					col1ValueW={fieldsFullWidth}
					col2ValueW={0}
				/>
				<FieldRow
					rowY={L.rows[4]}
					col1LabelW={36}
					col2LabelW={0}
					col1ValueW={fieldsFullWidth}
					col2ValueW={0}
				/>
			</g>
		</svg>
	)
}
