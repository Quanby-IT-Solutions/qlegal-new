"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import {
	ArrowLeft01Icon,
	Certificate01Icon,
	Shield01Icon,
	SmartPhone01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion, useReducedMotion } from "motion/react"

import { isNotarioPh, brand as siteBrand } from "@/core/brand/brand"
import { brandAssets } from "@/core/brand/brand-assets"
import { ThemeSwitcher } from "@/core/components/mode-toggle"
import { cn } from "@/core/lib/utils"
import { AuthIntroProvider, authIntroDelay, useAuthIntro } from "@/features/auth/components/auth-intro"
import "@/features/auth/styles/auth-intro.css"
import { BrandWave } from "@/features/home/brand-wave"
import { PoweredByQuanby } from "@/features/home/powered-by-quanby"
import { WarehouseThemeScope } from "@/features/warehouse-tokens/components/warehouse-theme-scope"
import { QUANBY_LEGAL_BRAND } from "@/features/warehouse-tokens/lib/quanby-legal-brand"

const AUTH_HOME_HREF = "/" as Route
const WORDMARK_ON_DARK = brandAssets.wordmarkOnDark

const BRAND_PILLARS = [
	{
		icon: SmartPhone01Icon,
		label: "Digital",
		title: "Modern notarization without boundaries.",
		body: `${siteBrand.name} transforms traditional notarization into a seamless digital experience, making it easy to send, review, pay and notarize documents online, anytime, anywhere in the Philippines.`,
	},
	{
		icon: Shield01Icon,
		label: "Secure",
		title: "Protection in every transaction.",
		body: "Every document is handled with care and confidentiality through secure digital workflows, encrypted records, and legally compliant processes that protect each transaction from start to finish.",
	},
	{
		icon: Certificate01Icon,
		label: "Trusted",
		title: "Built on legal integrity.",
		body: `${siteBrand.name} combines the authority of commissioned Electronic Notaries Public with dependable, reliable technology, delivering notarizations that are valid, binding, and trusted.`,
	},
] as const

const QUANBY_PILLARS = [
	{
		icon: Shield01Icon,
		label: "Secure",
		title: "Operator-only token inventory.",
		body: `The warehouse sits above ${siteBrand.name}. Only ${siteBrand.operator} operators can stock, supply, and approve platform token transfers.`,
	},
	{
		icon: Certificate01Icon,
		label: "Trusted",
		title: `Built for the ${siteBrand.name} network.`,
		body: `Tokens supplied here become the ${siteBrand.name} pool that firms allocate to their sub-organizations.`,
	},
	{
		icon: SmartPhone01Icon,
		label: "Controlled",
		title: "Audited supply, not public access.",
		body: `This console is reserved for ${siteBrand.operator} operators and is separate from ENP, client, and admin portals.`,
	},
] as const

type AuthBrand = "notarioph" | "qlegal" | "quanby"

interface AuthBrandShellProps {
	children: React.ReactNode
	footer?: React.ReactNode
	desktopAlign?: "start" | "center"
	/** Signup needs extra width for terms; compare is for account-type cards. */
	formWidth?: "narrow" | "wide" | "compare"
	/**
	 * `card` — standard sign-in / sign-up dialog chrome.
	 * `plain` — no dialog card (e.g. account-type chooser before auth).
	 */
	contentVariant?: "card" | "plain"
	/** Defaults to the configured portal brand; warehouse sign-in uses the explicit `quanby` variant. */
	brand?: AuthBrand
	/** Original Notario login/register intro: card shine plus a simple entrance per element. */
	introAnimation?: boolean
}

const fadeUp = {
	hidden: { opacity: 0, y: 14 },
	visible: {
		opacity: 1,
		y: 0,
		transition: { duration: 0.35, ease: "easeOut" as const },
	},
}

const fadeRight = {
	hidden: { opacity: 0, x: 16 },
	visible: {
		opacity: 1,
		x: 0,
		transition: { duration: 0.4, ease: "easeOut" as const },
	},
}

const stagger = {
	hidden: {},
	visible: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
}

function BackToHomeLink({ brand }: { brand: AuthBrand }) {
	if (brand === "quanby") {
		return (
			<a
				href={QUANBY_LEGAL_BRAND.siteUrl}
				target="_blank"
				rel="noopener noreferrer"
				className="inline-flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-white/80 transition-colors hover:text-white sm:text-sm"
			>
				<HugeiconsIcon icon={ArrowLeft01Icon} className="size-3.5" strokeWidth={2} />
				{QUANBY_LEGAL_BRAND.name}
			</a>
		)
	}

	return (
		<Link
			href={AUTH_HOME_HREF}
			className="inline-flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-white/80 transition-colors hover:text-white sm:text-sm"
		>
			<HugeiconsIcon icon={ArrowLeft01Icon} className="size-3.5" strokeWidth={2} />
			Back to {siteBrand.name}
		</Link>
	)
}

function BrandBackdrop({ brand }: { brand: AuthBrand }) {
	const quanby = brand === "quanby"
	const qlegal = brand === "qlegal"
	return (
		<>
			<div
				className="pointer-events-none absolute inset-0"
				style={{
					background:
						quanby || qlegal
							? "linear-gradient(135deg, #2a0142 0%, #4a0173 42%, #8b30ec 72%, #d91f8c 100%)"
							: "linear-gradient(135deg, #0B2A68 0%, #163f8f 42%, #2F6BFF 72%, #6B93FF 100%)",
				}}
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 opacity-[0.12]"
				style={{
					backgroundImage:
						"linear-gradient(to right, rgba(255,255,255,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.35) 1px, transparent 1px)",
					backgroundSize: "28px 28px",
				}}
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 opacity-[0.15] mix-blend-overlay"
				style={{
					backgroundImage:
						"url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
				}}
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute -top-24 left-[15%] size-[20rem] rounded-full bg-[#eef1f6]/10 blur-[100px] sm:size-[28rem]"
			/>
			<div
				aria-hidden="true"
				className={cn(
					"pointer-events-none absolute inset-x-0 bottom-0 h-[min(20vh,150px)] bg-linear-to-t to-transparent sm:h-[min(28vh,220px)] lg:h-[min(36vh,280px)]",
					quanby
						? "from-[#13091f]/45 sm:from-[#13091f]/50 lg:from-[#13091f]/55"
						: qlegal
							? "from-[#13091f]/45 sm:from-[#13091f]/50 lg:from-[#13091f]/55"
							: "from-[#061530]/45 sm:from-[#061530]/50 lg:from-[#061530]/55"
				)}
			/>
			<BrandWave
				tone="onDark"
				brand={brand === "notarioph" ? "notarioph" : "quanby"}
				idPrefix={quanby ? "auth-wave-quanby" : "auth-wave"}
				className="h-[min(14vh,105px)] opacity-80 sm:h-[min(18vh,140px)] sm:opacity-85 lg:h-[min(22vh,180px)] lg:opacity-90"
			/>
		</>
	)
}

function BrandPillars({
	compact = false,
	brand = "notarioph",
}: {
	compact?: boolean
	brand?: AuthBrand
}) {
	const intro = useAuthIntro()
	const pillars = brand === "quanby" ? QUANBY_PILLARS : BRAND_PILLARS
	const accent = brand === "notarioph" ? "bg-[#d71920]" : "bg-[#d7ad4b]"
	return (
		<ul
			className={cn(
				compact ? "grid grid-cols-3 gap-2" : "flex flex-col gap-3 [@media(max-height:700px)]:gap-2"
			)}
		>
			{pillars.map((pillar, index) => (
				<li
					key={pillar.label}
					className={cn(
						compact ? "px-2 py-2" : "px-0 py-1.5 [@media(max-height:700px)]:py-1",
						intro && "auth-intro-item"
					)}
					style={intro ? authIntroDelay(`${0.56 + index * 0.12}s`) : undefined}
				>
					{compact ? (
						<div className="flex flex-col items-start">
							<div className="flex size-8 items-center justify-center text-white">
								<HugeiconsIcon icon={pillar.icon} className="size-4" strokeWidth={2} />
							</div>
							<p className="mt-2.5 text-[0.6rem] font-semibold tracking-[0.18em] text-white/85 uppercase">
								{pillar.label}
							</p>
							<div className={cn("mt-1.5 h-px w-6", accent)} aria-hidden />
							<p className="mt-2 text-xs leading-snug font-semibold text-white">{pillar.title}</p>
						</div>
					) : (
						<div className="flex items-start gap-3">
							<div className="flex size-10 shrink-0 items-center justify-center text-white">
								<HugeiconsIcon icon={pillar.icon} className="size-5" strokeWidth={2} />
							</div>
							<div className="min-w-0">
								<p className="text-[0.65rem] font-semibold tracking-[0.18em] text-white/85 uppercase">
									{pillar.label}
								</p>
								<div className={cn("mt-1.5 h-px w-7", accent)} aria-hidden />
								<p className="mt-2 text-sm leading-snug font-semibold text-white">{pillar.title}</p>
								<p className="mt-1.5 text-xs leading-relaxed text-white/85">{pillar.body}</p>
							</div>
						</div>
					)}
				</li>
			))}
		</ul>
	)
}

function BrandAside({ reduceMotion, brand }: { reduceMotion: boolean | null; brand: AuthBrand }) {
	const intro = useAuthIntro()
	const motionProps =
		reduceMotion || intro
			? { initial: false as const, animate: undefined }
			: { initial: "hidden" as const, animate: "visible" as const }
	const quanby = brand === "quanby"

	return (
		<motion.aside
			className="relative z-10 flex w-full max-w-xl min-w-0 flex-col justify-center"
			variants={reduceMotion ? undefined : stagger}
			{...motionProps}
		>
			<motion.div
				variants={reduceMotion || intro ? undefined : fadeRight}
				className="flex flex-col gap-2 [@media(max-height:700px)]:gap-2 [@media(min-height:740px)]:gap-3"
			>
				<div className={intro ? "auth-intro-item" : undefined} style={intro ? authIntroDelay("0.18s") : undefined}>
					<PoweredByQuanby tone="onDark" />
				</div>

				<div className="space-y-1.5 [@media(min-height:740px)]:space-y-2">
					<h2
						className={cn(
							"text-xl leading-tight font-bold tracking-tight text-white lg:text-3xl xl:text-4xl [@media(max-height:700px)]:text-lg",
							intro && "auth-intro-item"
						)}
						style={intro ? authIntroDelay("0.3s") : undefined}
					>
						{quanby
							? `${siteBrand.operator} token warehouse`
							: "Electronic notarization for the Philippines"}
					</h2>
					<p
						className={cn(
							"text-sm leading-relaxed text-white/85 lg:text-base xl:text-lg [@media(max-height:700px)]:text-xs",
							intro && "auth-intro-item"
						)}
						style={intro ? authIntroDelay("0.42s") : undefined}
					>
						{quanby
							? `Stock platform inventory and supply tokens to ${siteBrand.name}.`
							: "Court-compliant workflows for attorneys, ENPs, and clients."}
					</p>
				</div>
			</motion.div>

			<motion.div
				variants={reduceMotion || intro ? undefined : fadeRight}
				className="mt-3 [@media(max-height:700px)]:mt-2 [@media(min-height:740px)]:mt-5"
			>
				<BrandPillars brand={brand} />
			</motion.div>
		</motion.aside>
	)
}

function AuthBrandMark({ brand }: { brand: AuthBrand }) {
	if (brand === "quanby") {
		return (
			<div className="flex items-center gap-2.5">
				<div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-[#13091f]">
					<Image
						src={QUANBY_LEGAL_BRAND.logoSrc}
						alt=""
						width={36}
						height={36}
						priority
						unoptimized
						className="size-9 object-contain"
					/>
				</div>
				<div className="min-w-0 leading-tight">
					<p className="truncate text-sm font-semibold tracking-tight text-[#4a0173] dark:text-white">
						{QUANBY_LEGAL_BRAND.name}
					</p>
					<p className="text-primary truncate text-[0.6875rem] font-medium">
						{QUANBY_LEGAL_BRAND.portalLabel}
					</p>
				</div>
			</div>
		)
	}

	return (
		<Link
			href={AUTH_HOME_HREF}
			aria-label={`${siteBrand.name} home`}
			className="inline-flex items-center"
		>
			<Image
				src={brandAssets.wordmark}
				alt={siteBrand.name}
				width={180}
				height={68}
				priority
				unoptimized
				className="h-10 w-auto object-contain sm:h-11 dark:hidden"
			/>
			<Image
				src={WORDMARK_ON_DARK}
				alt=""
				width={180}
				height={68}
				priority
				unoptimized
				className="hidden h-10 w-auto object-contain sm:h-11 dark:block"
			/>
		</Link>
	)
}

export function AuthBrandShell({
	children,
	footer,
	formWidth = "narrow",
	contentVariant = "card",
	brand = isNotarioPh ? "notarioph" : "qlegal",
	introAnimation = false,
}: AuthBrandShellProps) {
	const shouldReduceMotion = useReducedMotion()
	const intro = introAnimation && !shouldReduceMotion
	const [introPlaying, setIntroPlaying] = React.useState(intro)

	React.useEffect(() => {
		if (!intro) {
			setIntroPlaying(false)
			return
		}
		setIntroPlaying(true)
		const id = window.setTimeout(() => setIntroPlaying(false), 2800)
		return () => window.clearTimeout(id)
	}, [intro])
	const motionProps = shouldReduceMotion
		? { initial: false as const, animate: undefined }
		: { initial: "hidden" as const, animate: "visible" as const }
	const quanby = brand === "quanby"
	const formColumnMaxWidth =
		formWidth === "compare"
			? "max-w-5xl"
			: formWidth === "wide"
				? "max-w-xl lg:max-w-2xl"
				: "max-w-md"
	const useWideGrid = formWidth === "wide" || formWidth === "compare"

	const formBody = (
		<>
			{contentVariant === "card" ? (
				<div
					className={intro ? "auth-intro-item" : undefined}
					style={intro ? authIntroDelay("0.12s") : undefined}
				>
					<AuthBrandMark brand={brand} />
				</div>
			) : null}

			{React.Children.map(children, (child, index) => (
				<div key={index} className="w-full min-w-0">
					{child}
				</div>
			))}

			{footer ? <div className="w-full pt-0.5">{footer}</div> : null}
		</>
	)

	const shell = (
		<div
			className={cn(
				"fixed inset-0 z-0 flex w-full flex-col overflow-hidden",
				introPlaying && "auth-intro-play"
			)}
		>
			<BrandBackdrop brand={brand} />

			<div className="absolute inset-x-2.5 top-2.5 z-30 flex items-center justify-between sm:inset-x-4 sm:top-4">
				<div className={intro ? "auth-intro-item" : undefined} style={intro ? authIntroDelay("0.04s") : undefined}>
					<BackToHomeLink brand={brand} />
				</div>
				<div className={intro ? "auth-intro-item" : undefined} style={intro ? authIntroDelay("0.08s") : undefined}>
					<ThemeSwitcher className="border-white/15 bg-white/10 text-white shadow-lg backdrop-blur-md hover:bg-white/20 hover:text-white" />
				</div>
			</div>

			<div className="relative z-10 flex min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
				<div
					className={cn(
						"mx-auto flex min-h-full w-full items-center justify-center",
						"flex-col gap-4 px-4 pt-10 pb-6",
						"sm:gap-5 sm:px-6 sm:pt-12 sm:pb-8",
						formWidth === "compare"
							? "max-lg:max-w-5xl"
							: "max-lg:max-w-lg max-lg:portrait:pt-12 max-lg:portrait:pb-10",
						useWideGrid
							? "lg:grid lg:max-w-6xl lg:grid-cols-[minmax(22rem,34rem)_minmax(0,1fr)] lg:items-center lg:gap-10 lg:px-10 lg:pt-12 lg:pb-12"
							: "lg:grid lg:max-w-5xl lg:grid-cols-2 lg:items-center lg:gap-12 lg:px-10 lg:pt-12 lg:pb-12",
						"xl:gap-14",
						"lg:landscape:gap-8 lg:landscape:py-10",
						"[@media(max-height:700px)]:gap-3 [@media(max-height:700px)]:pt-10 [@media(max-height:700px)]:pb-6"
					)}
				>
					<motion.div
						className={cn(
							"mx-auto w-full min-w-0",
							formColumnMaxWidth,
							"lg:mx-0 lg:justify-self-end"
						)}
						variants={shouldReduceMotion ? undefined : stagger}
						{...motionProps}
					>
						{contentVariant === "plain" ? (
							<motion.div
								variants={shouldReduceMotion ? undefined : fadeUp}
								className="relative flex flex-col gap-3 sm:gap-4"
							>
								{formBody}
							</motion.div>
						) : (
							<motion.div
								variants={shouldReduceMotion || intro ? undefined : fadeUp}
								className={cn(
									"relative rounded-2xl border border-white/25 bg-white",
									quanby || brand === "qlegal"
										? "shadow-[0_24px_70px_-20px_rgba(74,1,115,0.55)] dark:border-white/10 dark:bg-[#1d0d2e]/95 dark:shadow-[0_24px_70px_-20px_rgba(0,0,0,0.65)]"
										: "shadow-[0_24px_70px_-20px_rgba(2,26,74,0.55)] dark:border-white/10 dark:bg-[#0a1a3d]/95 dark:shadow-[0_24px_70px_-20px_rgba(0,0,0,0.65)]"
								)}
							>
								{intro ? <span className="auth-card-shine" aria-hidden="true" /> : null}
								<div className="flex flex-col gap-3 p-4 sm:gap-4 sm:p-5 [@media(max-height:700px)]:gap-2.5 [@media(max-height:700px)]:p-3.5 [@media(min-height:740px)]:sm:p-6">
									{formBody}
								</div>
							</motion.div>
						)}

						<div className="mt-4 hidden px-0.5 sm:block lg:hidden">
							<BrandPillars compact brand={brand} />
						</div>
					</motion.div>

					<div className="hidden lg:block lg:justify-self-start">
						<BrandAside reduceMotion={shouldReduceMotion} brand={brand} />
					</div>
				</div>
			</div>
		</div>
	)

	const content = quanby ? <WarehouseThemeScope>{shell}</WarehouseThemeScope> : shell

	return <AuthIntroProvider enabled={intro}>{content}</AuthIntroProvider>
}
