"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import {
	FacebookIcon,
	LinkedinIcon,
	Location01Icon,
	Mail01Icon,
	YoutubeIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"
import { BrandWave } from "@/features/home/brand-wave"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { landingNavItemsForSubpage } from "@/features/home/lib/landing-nav-items"
import { NotarioPhLogo } from "@/features/home/notarioph-logo"
import { QuanbyLegalAttribution } from "@/features/home/quanby-legal-attribution"
import { MotionEffect } from "@/features/home/ui/motion-effect"
import { env } from "@/env"

const NPC_SEAL_SRC = "/compliance/npc-dpo-dps-seal.png?v=2"
const NPC_SEAL_ALT =
	"National Privacy Commission DPO/DPS Registration Seal, valid until January 14, 2027"
const COPYRIGHT_YEAR = 2026

const OFFICE_ADDRESS = {
	line1: "15/F Strata 2000",
	line2: "F. Ortigas Jr. Road, Ortigas Center",
	line3: "1605 Pasig City, Philippines",
} as const

const CONTACT_EMAIL = "inquiries@notario.ph"

/** Partner QR codes in the wave, bottom right (left of the support button). Each opens its site. */
const PARTNER_QR_CODES = [
	{
		href: "/juannotaryo",
		label: "JuanNotaryo",
		ariaLabel: "Open the JuanNotaryo page",
		src: "/juannotaryo/juannotaryo-qr.png",
		alt: "QR code for the JuanNotaryo page",
		labelClassName: "text-[#0b2a55]",
	},
	{
		href: "/prc",
		label: "PRC",
		ariaLabel: "Open the PRC Notaryo page",
		src: "/prc/prc-qr.png",
		alt: "QR code for the PRC Notaryo page",
		labelClassName: "text-[#041c52]",
	},
	{
		href: "/dfa",
		label: "DFA",
		ariaLabel: "Open the DFA Notaryo page",
		src: "/dfa/dfa-qr.png",
		alt: "QR code for the DFA Notaryo page",
		labelClassName: "text-[#060e2e]",
	},
] as const

const navLinks = landingNavItemsForSubpage()

const legalLinks = [
	{
		title: "Privacy Policy",
		href: (env.NEXT_PUBLIC_PRIVACY_URL || "/privacy-policy") as Route | string,
		external: Boolean(env.NEXT_PUBLIC_PRIVACY_URL),
	},
	{
		title: "Terms of Use",
		href: (env.NEXT_PUBLIC_TERMS_URL || "/terms-of-use") as Route | string,
		external: Boolean(env.NEXT_PUBLIC_TERMS_URL),
	},
]

const socialLinks = [
	{
		label: `Facebook - ${brand.name}`,
		href: "https://www.facebook.com/profile.php?id=61575593270836",
		icon: FacebookIcon,
	},
	{
		label: "LinkedIn",
		href: "https://www.linkedin.com/company/qbsolinc/",
		icon: LinkedinIcon,
	},
	{
		label: "YouTube",
		href: "https://www.youtube.com/@QuanbySolutions",
		icon: YoutubeIcon,
	},
]

const organizationJsonLd = {
	"@context": "https://schema.org",
	"@type": "Organization",
	"name": LANDING_BRAND.name,
	"alternateName": [
		...new Set(["Quanby Solutions, Inc.", brand.shortName, brand.accreditedFacility]),
	].filter(name => name !== brand.operator),
	"email": CONTACT_EMAIL,
	"url": env.NEXT_PUBLIC_APP_URL.replace(/\/$/, ""),
	"logo": `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}${LANDING_BRAND.markSrc}`,
	"address": {
		"@type": "PostalAddress",
		"streetAddress": "15/F Strata 2000, F. Ortigas Jr. Road, Ortigas Center",
		"addressLocality": "Pasig City",
		"postalCode": "1605",
		"addressCountry": "PH",
	},
	"sameAs": socialLinks.map(link => link.href),
}

function NpcRegistrationSeal({
	className,
	size = "sm",
}: {
	className?: string
	size?: "sm" | "md"
}) {
	const imageClassName = size === "md" ? "h-[4.75rem] w-auto sm:h-[5.25rem]" : "h-14 w-auto"

	return (
		<Dialog>
			<DialogTrigger
				type="button"
				className={cn(
					"group focus-visible:ring-ring inline-flex shrink-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
					className
				)}
				aria-label="View National Privacy Commission DPO/DPS registration seal"
			>
				<span className="inline-flex rounded-xl border border-[var(--brand-navy)]/8 bg-white p-2 shadow-[0_8px_24px_-14px_rgba(15,40,80,0.35)] transition-[transform,box-shadow] duration-200 group-hover:scale-[1.02] group-hover:shadow-[0_12px_28px_-12px_rgba(15,40,80,0.4)] dark:border-white/10 dark:bg-white">
					<Image
						src={NPC_SEAL_SRC}
						alt={NPC_SEAL_ALT}
						width={435}
						height={573}
						sizes={size === "md" ? "84px" : "56px"}
						className={imageClassName}
					/>
				</span>
			</DialogTrigger>
			<DialogContent className="gap-4 sm:max-w-md">
				<DialogHeader className="sm:text-left">
					<DialogTitle>NPC DPO/DPS Registration</DialogTitle>
					<DialogDescription>
						National Privacy Commission registration seal, valid through January 14, 2027.
					</DialogDescription>
				</DialogHeader>
				<div className="mx-auto flex w-full max-w-sm justify-center rounded-lg border border-black/10 bg-white p-4">
					<Image
						src={NPC_SEAL_SRC}
						alt={NPC_SEAL_ALT}
						width={435}
						height={573}
						sizes="(max-width: 640px) 90vw, 384px"
						className="h-auto w-full max-w-sm"
						priority
					/>
				</div>
			</DialogContent>
		</Dialog>
	)
}

function NpcRegistrationCard({ className }: { className?: string }) {
	return (
		<div
			className={cn(
				"flex w-full max-w-xl items-center gap-4 rounded-2xl border border-[var(--brand-navy)]/8 bg-[color-mix(in_srgb,var(--brand-royal)_6%,#ffffff)] px-4 py-3.5 sm:gap-5 sm:px-5 sm:py-4",
				"dark:border-white/10 dark:bg-[color-mix(in_srgb,var(--brand-royal)_14%,var(--brand-midnight-elevated))]",
				className
			)}
		>
			<NpcRegistrationSeal size="md" />
			<div className="min-w-0 flex-1">
				<p className="text-sm leading-snug font-bold tracking-tight text-[var(--brand-navy)] sm:text-[0.95rem] dark:text-white">
					Registered with the National Privacy Commission
				</p>
				<p className="mt-1.5 text-xs leading-relaxed text-[var(--brand-navy)]/65 sm:text-[0.8rem] dark:text-white/65">
					DPO/DPS registration under the Data Privacy Act of 2012 (RA 10173). Valid through January
					14, 2027.
				</p>
			</div>
		</div>
	)
}

export function Footer() {
	return (
		<footer
			id="contact"
			className="relative overflow-x-clip border-t border-[var(--brand-navy)]/10 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--brand-royal)_5%,#ffffff)_0%,#ffffff_55%)] dark:border-white/10 dark:bg-[linear-gradient(180deg,color-mix(in_srgb,var(--brand-royal)_16%,var(--brand-midnight))_0%,var(--brand-midnight)_55%)]"
		>
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
			/>

			<div className="relative z-10 mx-auto max-w-7xl px-6 pt-14 min-[1920px]:max-w-[112rem] min-[1920px]:px-28 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-32 sm:px-10 lg:px-14 lg:pt-16 xl:max-w-[88rem] xl:px-20 2xl:max-w-[100rem] 2xl:px-24">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5, ease: "easeOut" }}
					className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)_minmax(0,0.75fr)] lg:gap-12"
				>
					{/* Brand + address */}
					<div className="space-y-5">
						<div className="flex items-center gap-2 sm:gap-3">
							<NotarioPhLogo href={"/" as Route} size="default" variant="header" />
							<QuanbyLegalAttribution className="w-24 sm:w-28" />
						</div>
						<p className="max-w-sm text-sm leading-relaxed text-[var(--brand-navy)]/75 dark:text-white/70">
							Digital. Secure. Trusted. Electronic notarization for the Philippines.
						</p>
						<div className="space-y-3 text-sm">
							<p className="flex gap-2.5">
								<span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--brand-royal)]/10 text-[var(--brand-royal)]">
									<HugeiconsIcon
										icon={Location01Icon}
										strokeWidth={2}
										className="size-4"
										aria-hidden
									/>
								</span>
								<span className="text-muted-foreground leading-relaxed">
									<span className="sr-only">Office address: </span>
									<span className="text-foreground font-medium">{OFFICE_ADDRESS.line1}</span>
									<br />
									{OFFICE_ADDRESS.line2}
									<br />
									{OFFICE_ADDRESS.line3}
								</span>
							</p>
							<p className="flex gap-2.5">
								<span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--brand-royal)]/10 text-[var(--brand-royal)]">
									<HugeiconsIcon
										icon={Location01Icon}
										strokeWidth={2}
										className="size-4"
										aria-hidden
									/>
								</span>
								<span className="text-muted-foreground leading-relaxed">
									<span className="sr-only">Office address: </span>
									<span className="text-foreground font-medium">4F DOSC Bldg</span>
									<br />
									Landco Business Park Kapantawan
									<br />
									Legazpi City, Albay 4500
								</span>
							</p>
							<a
								href={`mailto:${CONTACT_EMAIL}`}
								className="text-muted-foreground hover:text-foreground inline-flex items-center gap-2.5 transition-colors"
							>
								<span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--brand-royal)]/10 text-[var(--brand-royal)]">
									<HugeiconsIcon icon={Mail01Icon} strokeWidth={2} className="size-4" aria-hidden />
								</span>
								{CONTACT_EMAIL}
							</a>
						</div>
					</div>

					{/* Explore */}
					<div>
						<p className="text-[0.7rem] font-semibold tracking-[0.16em] text-[var(--brand-royal)] uppercase">
							Explore
						</p>
						<nav
							aria-label="Explore"
							className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2.5 sm:grid-cols-1"
						>
							{navLinks.map(link => (
								<Link
									key={link.href}
									href={link.href as Route}
									className="text-muted-foreground text-sm font-medium transition-colors hover:text-[var(--brand-navy)] dark:hover:text-white"
								>
									{link.label}
								</Link>
							))}
						</nav>
					</div>

					{/* Connect */}
					<div>
						<p className="text-[0.7rem] font-semibold tracking-[0.16em] text-[var(--brand-royal)] uppercase">
							Connect
						</p>
						<p className="text-muted-foreground mt-4 max-w-xs text-sm leading-relaxed">
							Follow {brand.name} for updates on electronic notarization across the Philippines.
						</p>
						<div className="mt-5 flex items-center gap-2.5">
							{socialLinks.map(link => (
								<a
									key={link.href}
									href={link.href}
									target="_blank"
									rel="noopener noreferrer"
									aria-label={link.label}
									className="border-border/70 text-muted-foreground flex size-10 items-center justify-center rounded-full border bg-white/70 transition-[transform,colors,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[var(--brand-royal)]/35 hover:text-[var(--brand-royal)] hover:shadow-sm dark:bg-white/5"
								>
									<HugeiconsIcon icon={link.icon} strokeWidth={2} className="size-4" aria-hidden />
								</a>
							))}
						</div>
						<p className="text-muted-foreground mt-6 text-[0.65rem] font-semibold tracking-[0.16em] uppercase">
							People · Documents · Opportunities
						</p>
					</div>
				</MotionEffect>

				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 18 }}
					delay={0.06}
					transition={{ duration: 0.45, ease: "easeOut" }}
				>
					<div className="mt-12 flex flex-col gap-5 border-t border-[var(--brand-navy)]/10 pt-8 pb-10 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:pb-12 dark:border-white/10">
						<NpcRegistrationCard className="max-w-xl sm:max-w-lg lg:max-w-xl" />

						<div className="flex flex-col gap-3 sm:items-end sm:text-right">
							<p className="text-muted-foreground text-xs leading-relaxed sm:text-[0.8rem]">
								&copy; {COPYRIGHT_YEAR} {LANDING_BRAND.name}. All rights reserved.
							</p>
							<div className="flex flex-wrap items-center gap-x-5 gap-y-2 sm:justify-end">
								{legalLinks.map(link =>
									link.external ? (
										<a
											key={link.title}
											href={link.href}
											target="_blank"
											rel="noopener noreferrer"
											className="text-muted-foreground hover:text-foreground text-xs font-medium transition-colors"
										>
											{link.title}
										</a>
									) : (
										<Link
											key={link.title}
											href={link.href as Route}
											className="text-muted-foreground hover:text-foreground text-xs font-medium transition-colors"
										>
											{link.title}
										</Link>
									)
								)}
							</div>
						</div>
					</div>
				</MotionEffect>
			</div>

			{/* Brand wave + pixel scatter anchored below footer content */}
			<div className="relative h-[min(22vh,180px)] w-full overflow-hidden sm:h-[min(24vh,200px)]">
				<BrandWave tone="light" idPrefix="footer-wave-light" className="h-full dark:hidden" />
				<BrandWave tone="onDark" idPrefix="footer-wave-dark" className="hidden h-full dark:block" />
				<div className="absolute right-[5.75rem] bottom-3 z-10 flex items-end gap-1 sm:right-[6.5rem] sm:bottom-4 sm:gap-3">
					{PARTNER_QR_CODES.map(qr => (
						<Link
							key={qr.href}
							href={qr.href as Route}
							aria-label={qr.ariaLabel}
							className="flex flex-col items-center gap-0.5 rounded-xl bg-white p-1 shadow-md sm:p-1.5"
						>
							<Image
								src={qr.src}
								alt={qr.alt}
								width={112}
								height={112}
								className="size-14 sm:size-24"
							/>
							<span
								className={cn(
									"text-[0.5625rem] leading-none font-semibold tracking-tight whitespace-nowrap sm:text-xs sm:tracking-normal",
									qr.labelClassName
								)}
							>
								{qr.label}
							</span>
						</Link>
					))}
				</div>
			</div>
		</footer>
	)
}
