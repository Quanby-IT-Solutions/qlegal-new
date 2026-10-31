"use client"

import { motion, useReducedMotion } from "motion/react"

import { brand as siteBrand } from "@/core/brand/brand"
import { cn } from "@/core/lib/utils"

/** NotarioPH by QLegal brand palette */
const NOTARIO_BLUE = "#0B2A68"
const NOTARIO_RED = "#D71920"
const LIGHT_BLUE = "#2F6BFF"
const LIGHT_GRAY = "#EEF1F6"

const QUANBY_DEEP = "#4a0173"
const QUANBY_VIOLET = "#8b30ec"
const QUANBY_MAGENTA = "#d91f8c"
const QUANBY_MIST = "#f7f4fb"

/**
 * Single-line path data — multiline JSX string literals keep Windows `\r\n`
 * and tabs on the client while SSR may normalize whitespace, causing hydration mismatches.
 */
const WAVE_NAVY =
	"M0 72 C140 28 240 110 380 88 C520 66 620 140 760 158 C900 176 1020 120 1180 95 C1280 80 1360 88 1440 78 L1440 240 L0 240 Z"
const WAVE_LIGHT_BLUE =
	"M0 105 C150 65 260 125 400 108 C540 90 640 155 780 168 C920 180 1040 135 1200 115 C1300 102 1370 110 1440 100 L1440 240 L0 240 Z"
const WAVE_FROST =
	"M0 85 C110 45 200 100 310 88 C420 76 500 125 580 142 C640 154 700 160 760 168 L720 240 L0 240 Z"
const WAVE_MIST =
	"M0 118 C160 90 280 135 420 122 C560 108 650 155 780 165 C900 174 1020 145 1160 128 C1260 116 1350 122 1440 115 L1440 155 C1340 160 1250 155 1160 148 C1020 138 900 168 780 185 C640 200 540 155 400 148 C260 140 140 120 0 148 Z"
const WAVE_RED_ACCENT = "M640 155 C780 172 920 130 1080 105 C1200 90 1320 98 1440 90"

/**
 * Brand wave + pixel scatter.
 * Landing: anchors the hero above the next section.
 * Auth: grounds the full-bleed sign-in canvas and leads the eye
 * toward the Digital / Secure / Trusted pillars (workflow → trust).
 */
export function BrandWave({
	tone = "light",
	className,
	idPrefix = "brand",
	brand = siteBrand.id === "qlegal" ? "quanby" : "notarioph",
}: {
	/** `light` = landing canvas; `onDark` = auth gradient */
	tone?: "light" | "onDark"
	className?: string
	/** Unique SVG gradient/filter ids when multiple waves mount */
	idPrefix?: string
	/**
	 * Which kit to draw in. Defaults to the brand this build serves (`SET-3`); the
	 * warehouse console passes `quanby` explicitly because it is the operator's tooling
	 * whichever door it is reached through.
	 */
	brand?: "notarioph" | "quanby"
}) {
	const onDark = tone === "onDark"
	const quanby = brand === "quanby"
	const deep = quanby ? QUANBY_DEEP : NOTARIO_BLUE
	const light = quanby ? QUANBY_VIOLET : LIGHT_BLUE
	const accent = quanby ? QUANBY_MAGENTA : NOTARIO_RED
	const frost = quanby ? QUANBY_MIST : LIGHT_GRAY
	const g = (name: string) => `${idPrefix}-${name}`
	const reduceMotion = useReducedMotion()

	return (
		<div
			className={cn(
				"pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden",
				onDark ? "h-[min(22vh,180px)] opacity-90" : "h-[min(24vh,200px)]",
				className
			)}
			aria-hidden
		>
			<svg
				className="absolute inset-0 size-full"
				viewBox="0 0 1440 240"
				preserveAspectRatio="none"
				xmlns="http://www.w3.org/2000/svg"
			>
				<defs>
					<linearGradient id={g("navy")} x1="0" y1="0" x2="0" y2="1">
						<stop
							offset="0%"
							stopColor={onDark ? (quanby ? "#2a0142" : "#0B2A68") : deep}
							stopOpacity={onDark ? 0.95 : 1}
						/>
						<stop
							offset="100%"
							stopColor={onDark ? (quanby ? "#13091f" : "#010d28") : deep}
							stopOpacity={1}
						/>
					</linearGradient>
					<linearGradient id={g("light-blue")} x1="0%" y1="0%" x2="100%" y2="0%">
						<stop offset="0%" stopColor={light} stopOpacity={onDark ? 0.55 : 0.75} />
						<stop offset="55%" stopColor={light} stopOpacity={onDark ? 0.35 : 0.45} />
						<stop offset="100%" stopColor={light} stopOpacity={onDark ? 0.45 : 0.55} />
					</linearGradient>
					<linearGradient id={g("frost")} x1="0%" y1="0%" x2="40%" y2="100%">
						<stop
							offset="0%"
							stopColor={onDark ? "#ffffff" : frost}
							stopOpacity={onDark ? 0.35 : 0.95}
						/>
						<stop
							offset="50%"
							stopColor={onDark ? "#ffffff" : frost}
							stopOpacity={onDark ? 0.12 : 0.55}
						/>
						<stop offset="100%" stopColor={onDark ? "#ffffff" : frost} stopOpacity={0.05} />
					</linearGradient>
					<linearGradient id={g("mist")} x1="0%" y1="0%" x2="100%" y2="0%">
						<stop offset="0%" stopColor={light} stopOpacity={onDark ? 0.28 : 0.35} />
						<stop
							offset="100%"
							stopColor={onDark ? "#ffffff" : frost}
							stopOpacity={onDark ? 0.1 : 0.2}
						/>
					</linearGradient>
				</defs>

				{/* Deep base — high left, trough, right rise */}
				<motion.path
					d={WAVE_NAVY}
					fill={`url(#${g("navy")})`}
					initial={reduceMotion ? false : { opacity: 0, y: 24 }}
					animate={{ opacity: 1, y: 0 }}
					transition={
						reduceMotion
							? { duration: 0 }
							: { duration: 0.8, delay: 0.22, ease: [0.22, 1, 0.36, 1] }
					}
				/>

				{/* Light Blue mid layer */}
				<motion.path
					d={WAVE_LIGHT_BLUE}
					fill={`url(#${g("light-blue")})`}
					initial={reduceMotion ? false : { opacity: 0, y: 28 }}
					animate={{ opacity: 1, y: 0 }}
					transition={
						reduceMotion
							? { duration: 0 }
							: { duration: 0.85, delay: 0.3, ease: [0.22, 1, 0.36, 1] }
					}
				/>

				{/* Frost on left peak */}
				<motion.path
					d={WAVE_FROST}
					fill={`url(#${g("frost")})`}
					opacity={onDark ? 0.7 : 0.85}
					initial={reduceMotion ? false : { opacity: 0, y: 20 }}
					animate={{ opacity: onDark ? 0.7 : 0.85, y: 0 }}
					transition={
						reduceMotion
							? { duration: 0 }
							: { duration: 0.8, delay: 0.38, ease: [0.22, 1, 0.36, 1] }
					}
				/>

				{/* Soft mist ribbon */}
				<motion.path
					d={WAVE_MIST}
					fill={`url(#${g("mist")})`}
					initial={reduceMotion ? false : { opacity: 0, y: 18 }}
					animate={{ opacity: 1, y: 0 }}
					transition={
						reduceMotion
							? { duration: 0 }
							: { duration: 0.8, delay: 0.44, ease: [0.22, 1, 0.36, 1] }
					}
				/>

				{/* Accent along right crest */}
				<motion.path
					d={WAVE_RED_ACCENT}
					stroke={accent}
					strokeWidth="3"
					strokeLinecap="round"
					fill="none"
					initial={reduceMotion ? false : { pathLength: 0, opacity: 0 }}
					animate={{ pathLength: 1, opacity: 1 }}
					transition={
						reduceMotion
							? { duration: 0 }
							: { duration: 1.1, delay: 0.55, ease: [0.22, 1, 0.36, 1] }
					}
				/>
			</svg>

			{/* Square pixels rising from the right crest toward brand content */}
			<svg
				className="absolute inset-0 size-full overflow-visible"
				viewBox="0 0 1440 240"
				preserveAspectRatio="xMidYMax meet"
				xmlns="http://www.w3.org/2000/svg"
			>
				<defs>
					<filter id={g("pixel-glow")} x="-50%" y="-50%" width="200%" height="200%">
						<feDropShadow
							dx="0"
							dy="1"
							stdDeviation="1.4"
							floodColor={onDark ? "#ffffff" : deep}
							floodOpacity={onDark ? 0.25 : 0.2}
						/>
					</filter>
				</defs>
				{PIXELS.map((pixel, i) => {
					const fill =
						pixel.fill === "navy"
							? onDark
								? "#ffffff"
								: deep
							: pixel.fill === "light"
								? light
								: pixel.fill === "red"
									? accent
									: onDark
										? "rgba(255,255,255,0.7)"
										: frost
					return (
						<motion.rect
							key={`${pixel.x}-${pixel.y}-${pixel.size}`}
							x={pixel.x}
							y={pixel.y}
							width={pixel.size}
							height={pixel.size}
							rx={pixel.size > 10 ? 1.5 : 0.5}
							fill={fill}
							opacity={onDark ? pixel.opacity * 0.9 : pixel.opacity}
							filter={pixel.size >= 10 ? `url(#${g("pixel-glow")})` : undefined}
							initial={reduceMotion ? false : { opacity: 0, y: pixel.y + 10 }}
							animate={
								reduceMotion
									? undefined
									: {
											opacity: [pixel.opacity * 0.8, pixel.opacity, pixel.opacity * 0.85],
											y: [pixel.y, pixel.y - 5, pixel.y],
										}
							}
							transition={{
								duration: 3.5 + (i % 5) * 0.35,
								delay: 0.2 + i * 0.04,
								repeat: Number.POSITIVE_INFINITY,
								ease: "easeInOut",
							}}
						/>
					)
				})}
			</svg>
		</div>
	)
}

const PIXELS = [
	{ x: 820, y: 118, size: 8, fill: "light" as const, opacity: 0.85 },
	{ x: 850, y: 95, size: 14, fill: "navy" as const, opacity: 0.9 },
	{ x: 878, y: 128, size: 6, fill: "red" as const, opacity: 0.95 },
	{ x: 900, y: 78, size: 10, fill: "light" as const, opacity: 0.88 },
	{ x: 925, y: 108, size: 5, fill: "gray" as const, opacity: 0.75 },
	{ x: 948, y: 58, size: 16, fill: "light" as const, opacity: 0.92 },
	{ x: 978, y: 92, size: 7, fill: "navy" as const, opacity: 0.85 },
	{ x: 1000, y: 42, size: 5, fill: "red" as const, opacity: 0.9 },
	{ x: 1020, y: 72, size: 12, fill: "light" as const, opacity: 0.88 },
	{ x: 1048, y: 28, size: 8, fill: "navy" as const, opacity: 0.8 },
	{ x: 1070, y: 58, size: 5, fill: "gray" as const, opacity: 0.65 },
	{ x: 1092, y: 18, size: 11, fill: "light" as const, opacity: 0.9 },
	{ x: 1120, y: 48, size: 6, fill: "red" as const, opacity: 0.88 },
	{ x: 1140, y: 8, size: 9, fill: "navy" as const, opacity: 0.82 },
	{ x: 1165, y: 38, size: 5, fill: "light" as const, opacity: 0.7 },
	{ x: 1185, y: -2, size: 14, fill: "light" as const, opacity: 0.85 },
	{ x: 1215, y: 28, size: 7, fill: "navy" as const, opacity: 0.78 },
	{ x: 1235, y: -12, size: 5, fill: "red" as const, opacity: 0.85 },
	{ x: 1255, y: 18, size: 10, fill: "light" as const, opacity: 0.8 },
	{ x: 1280, y: -8, size: 6, fill: "gray" as const, opacity: 0.55 },
	{ x: 1300, y: 22, size: 8, fill: "navy" as const, opacity: 0.75 },
	{ x: 1325, y: -15, size: 12, fill: "light" as const, opacity: 0.82 },
	{ x: 1355, y: 12, size: 5, fill: "red" as const, opacity: 0.8 },
	{ x: 1375, y: -5, size: 7, fill: "navy" as const, opacity: 0.7 },
	{ x: 1395, y: 20, size: 9, fill: "light" as const, opacity: 0.78 },
	{ x: 880, y: 55, size: 4, fill: "light" as const, opacity: 0.5 },
	{ x: 960, y: 22, size: 5, fill: "navy" as const, opacity: 0.55 },
	{ x: 1060, y: -5, size: 4, fill: "gray" as const, opacity: 0.45 },
	{ x: 1220, y: -22, size: 5, fill: "light" as const, opacity: 0.45 },
	{ x: 1340, y: -28, size: 6, fill: "navy" as const, opacity: 0.5 },
] as const
