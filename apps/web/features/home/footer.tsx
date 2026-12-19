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
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { landingNavItemsForSubpage } from "@/features/home/lib/landing-nav-items"
import { NotarioPhLogo } from "@/features/home/notarioph-logo"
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

/** Partner QR codes, shown on the left of the footer utility row, well clear of the Notie launcher. Each opens its site. */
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
		ariaLabel: "Open the PRC page",
		src: "/prc/prc-qr.png",
		alt: "QR code for the PRC page",
		labelClassName: "text-[#041c52]",
	},
	{
		href: "/dfa",
		label: "DFA",
		ariaLabel: "Open the DFA page",
		src: "/dfa/dfa-qr.png",
		alt: "QR code for the DFA page",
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
	const imageClassName = size === "md" ? "h-[4.75rem] w-auto sm:h-[5.25rem]" : "h-11 w-auto"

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
				"flex w-full items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 shadow-xs",
				"dark:border-white/10 dark:bg-[color-mix(in_srgb,var(--brand-royal)_14%,var(--brand-midnight-elevated))]",
				className
			)}
		>
			<NpcRegistrationSeal size="sm" />
			<div className="min-w-0 flex-1">
				<p className="text-[0.8rem] leading-snug font-semibold tracking-tight text-[var(--brand-navy)] dark:text-white">
					Registered with the National Privacy Commission
				</p>
				<p className="mt-1 text-[0.7rem] leading-relaxed text-[var(--brand-navy)]/65 dark:text-white/65">
					DPO/DPS registration under the Data Privacy Act of 2012 (RA 10173). Valid through January
					14, 2027.
				</p>
			</div>
		</div>
	)
}

const COLUMN_HEADING =
	"text-[0.68rem] font-bold tracking-[0.16em] text-[var(--brand-royal)] uppercase"

const FOOTER_LINK =
	"text-muted-foreground inline-block whitespace-nowrap text-sm font-medium underline-offset-4 transition-colors hover:text-[var(--brand-royal)] hover:underline dark:hover:text-white"

/** Footer link groups. Every item keeps the label and href it has in the site navigation. */
const FOOTER_LINK_GROUPS = [
	{
		title: "Services",
		labels: ["Book a Notary", "Book Consultation", "Notarization Options", "Check My Document"],
	},
	{ title: "Resources", labels: ["How It Works", "Events", "Support"] },
] as const

const footerLinkGroups = (() => {
	const grouped = new Set<string>(FOOTER_LINK_GROUPS.flatMap(group => [...group.labels]))
	const groups = FOOTER_LINK_GROUPS.map(group => ({
		title: group.title as string,
		links: group.labels.flatMap(label => navLinks.filter(link => link.label === label)),
	}))
	// Any navigation item not listed above still appears, so no footer link is ever dropped.
	const rest = navLinks.filter(link => !grouped.has(link.label))
	if (rest.length > 0) groups[groups.length - 1]!.links.push(...rest)
	return groups
})()

function FooterLinkList({ links, className }: { links: typeof navLinks; className?: string }) {
	return (
		<ul className={cn("flex flex-col gap-2.5", className)}>
			{links.map(link => (
				<li key={link.href}>
					{link.external ? (
						<a href={link.href} className={FOOTER_LINK}
						>
							{link.label}
						</a>
					) : (
						<Link href={link.href as Route} className={FOOTER_LINK}>
							{link.label}
						</Link>
					)}
				</li>
			))}
		</ul>
	)
}

const CONTAINER =
	"mx-auto max-w-7xl px-6 min-[1920px]:max-w-[112rem] min-[1920px]:px-28 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-32 sm:px-10 lg:px-14 xl:max-w-[88rem] xl:px-20 2xl:max-w-[100rem] 2xl:px-24"

export function Footer() {
	return (
		<footer
			id="contact"
			className="relative overflow-x-clip border-t border-slate-200 bg-slate-50/90 dark:border-white/10 dark:bg-[linear-gradient(180deg,color-mix(in_srgb,var(--brand-royal)_14%,var(--brand-midnight))_0%,var(--brand-midnight)_60%)]"
		>
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
			/>

			<div className={cn("relative z-10 pt-6 pb-7 lg:pt-8 lg:pb-8", CONTAINER)}>
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 16 }}
					transition={{ duration: 0.45, ease: "easeOut" }}
					className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[minmax(23rem,1.9fr)_minmax(0,0.75fr)_minmax(0,0.65fr)_minmax(0,1fr)] lg:gap-8 xl:gap-10"
				>
					{/* Brand + offices */}
					<div className="space-y-3">
						<div className="flex flex-wrap items-center gap-x-3 gap-y-4 sm:gap-x-4 lg:flex-nowrap">
							<NotarioPhLogo href={"/" as Route} size="default" variant="header" />
							{/* Co-brand lockup: divider + Quanby Legal mark sized to match the NotarioPH lockup.
							    The artwork's baked-in "Operated by" line is clipped out of view (not altered) and
							    re-set as a lighter label so the emblem itself can match NotarioPH's height.
							    Logo pixels and SCP-approved purple/magenta colors are untouched. */}
							<div className="flex items-center gap-3 sm:gap-4">
								<span
									aria-hidden
									className="h-9 w-px shrink-0 bg-slate-300/90 sm:h-10 dark:bg-white/20"
								/>
								<span
									className="relative inline-flex shrink-0 items-center"
									role="img"
									aria-label="Operated by Quanby Legal, by Quanby Solutions, Inc."
								>
									<span
										aria-hidden
										className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-[0.6875rem] leading-none font-semibold tracking-[0.06em] whitespace-nowrap text-[var(--brand-navy)]/75 dark:text-white/75"
									>
										Operated by
									</span>
									<span className="relative block aspect-[2023/569] w-[8.25rem] overflow-hidden sm:w-[9rem] xl:w-[9.75rem]">
										<Image
											src="/partners/quanby-legal-operated-wordmark.png"
											alt=""
											width={2023}
											height={777}
											sizes="160px"
											className="absolute left-0 h-auto w-full max-w-none dark:hidden"
											style={{ top: "-36.555%" }}
										/>
										<Image
											src="/partners/quanby-legal-operated-wordmark-white.png"
											alt=""
											width={2023}
											height={777}
											sizes="160px"
											className="absolute left-0 hidden h-auto w-full max-w-none dark:block"
											style={{ top: "-36.555%" }}
										/>
									</span>
								</span>
							</div>
						</div>
						<p className="max-w-sm text-sm leading-relaxed text-[var(--brand-navy)]/75 dark:text-white/70">
							Digital. Secure. Trusted. Electronic notarization for the Philippines.
						</p>
						<div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
							<p className="flex gap-2">
								<HugeiconsIcon
									icon={Location01Icon}
									strokeWidth={2}
									className="mt-0.5 size-3.5 shrink-0 text-[var(--brand-royal)]"
									aria-hidden
								/>
								<span className="text-muted-foreground leading-relaxed">
									<span className="sr-only">Office address: </span>
									<span className="font-semibold text-[var(--brand-navy)] dark:text-white">{OFFICE_ADDRESS.line1}</span>
									<br />
									{OFFICE_ADDRESS.line2}
									<br />
									{OFFICE_ADDRESS.line3}
								</span>
							</p>
							<p className="flex gap-2">
								<HugeiconsIcon
									icon={Location01Icon}
									strokeWidth={2}
									className="mt-0.5 size-3.5 shrink-0 text-[var(--brand-royal)]"
									aria-hidden
								/>
								<span className="text-muted-foreground leading-relaxed">
									<span className="sr-only">Office address: </span>
									<span className="font-semibold text-[var(--brand-navy)] dark:text-white">4F DOSC Bldg</span>
									<br />
									Landco Business Park Kapantawan
									<br />
									Legazpi City, Albay 4500
								</span>
							</p>
						</div>
						<a
							href={`mailto:${CONTACT_EMAIL}`}
							className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--brand-navy)] underline-offset-4 transition-colors hover:text-[var(--brand-royal)] hover:underline dark:text-white"
						>
							<HugeiconsIcon
								icon={Mail01Icon}
								strokeWidth={2}
								className="size-3.5 shrink-0 text-[var(--brand-royal)]"
								aria-hidden
							/>
							{CONTACT_EMAIL}
						</a>
					</div>

					{/* Services + Resources: two single-line link columns */}
					<nav
						aria-label="Explore"
						className="grid grid-cols-2 gap-x-6 gap-y-6 sm:gap-x-8 lg:contents"
					>
						{footerLinkGroups.map(group => (
							<div key={group.title}>
								<p className={COLUMN_HEADING}>{group.title}</p>
								<FooterLinkList links={group.links} className="mt-3.5" />
							</div>
						))}
					</nav>

					{/* Connect */}
					<div className="sm:col-span-2 lg:col-span-1">
						<p className={COLUMN_HEADING}>Connect</p>
						<p className="text-muted-foreground mt-2 max-w-xs text-xs leading-relaxed">
							Follow {brand.name} for updates on electronic notarization across the Philippines.
						</p>
						<div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
							<div className="flex items-center gap-2">
								{socialLinks.map(link => (
									<a
										key={link.href}
										href={link.href}
										target="_blank"
										rel="noopener noreferrer"
										aria-label={link.label}
										className="border-border/70 text-muted-foreground flex size-8 items-center justify-center rounded-full border bg-white/70 transition-[colors,border-color,box-shadow] duration-200 hover:border-[var(--brand-royal)]/35 hover:text-[var(--brand-royal)] hover:shadow-sm dark:bg-white/5"
									>
										<HugeiconsIcon
											icon={link.icon}
											strokeWidth={2}
											className="size-3.5"
											aria-hidden
										/>
									</a>
								))}
							</div>
							<p className="text-[0.62rem] font-bold tracking-[0.16em] text-[var(--brand-navy)]/70 uppercase dark:text-white/70">
								People · Documents · Opportunities
							</p>
						</div>
					</div>
				</MotionEffect>

					{/* Trust & Verification strip: NPC accreditation beside the official QR codes, left-aligned
					    so the bottom-right corner stays clear of the floating Notie launcher and greeting bubble */}
					<div className="mt-5 flex flex-col gap-5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 lg:flex-row lg:items-center lg:gap-10 dark:border-white/10 dark:bg-white/5">
						<div className="min-w-0 lg:max-w-xl">
							<p className={COLUMN_HEADING}>Accreditation</p>
							<NpcRegistrationCard className="mt-3 border-0 bg-transparent px-0 py-0 shadow-none" />
						</div>
						<div
							aria-hidden
							className="h-px w-full bg-slate-200 lg:h-20 lg:w-px dark:bg-white/10"
						/>
						<div className="min-w-0">
							<p className={COLUMN_HEADING}>Official QR Codes</p>
							<div className="mt-3 flex items-end gap-2 pr-16 sm:gap-3 sm:pr-20 lg:pr-0">
								{PARTNER_QR_CODES.map(qr => (
									<Link
										key={qr.href}
										href={qr.href as Route}
										aria-label={qr.ariaLabel}
										className="flex flex-col items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-50/80 p-1 shadow-xs transition-[box-shadow,border-color] hover:border-[var(--brand-royal)]/30 hover:shadow-md sm:p-1.5 dark:border-white/10 dark:bg-white"
									>
										<Image
											src={qr.src}
											alt={qr.alt}
											width={112}
											height={112}
											className="size-12 sm:size-14"
										/>
										<span
											className={cn(
												"text-[0.5625rem] leading-none font-semibold tracking-tight whitespace-nowrap sm:text-[0.65rem]",
												qr.labelClassName
											)}
										>
											{qr.label}
										</span>
									</Link>
								))}
							</div>
						</div>
					</div>
				</div>

			{/* Legal bar */}
			<div className="border-t border-slate-200 dark:border-white/10">
				<div className={cn("py-3.5", CONTAINER)}>
					{/* Right padding sits on this inner wrapper: cn/tailwind-merge drops pr-* placed beside the container's px-* */}
					<div className="flex flex-col gap-2 pr-16 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:pr-20 lg:pr-28">
						<p className="text-muted-foreground text-xs leading-relaxed">
							&copy; {COPYRIGHT_YEAR} {LANDING_BRAND.name}. All rights reserved.
						</p>
						<div className="flex flex-wrap items-center gap-x-5 gap-y-1">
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
			</div>

			{/* Slim brand accent rule replaces the tall decorative wave */}
			<div
				aria-hidden
				className="h-1 w-full bg-[linear-gradient(90deg,#0B2A68_0%,#2F6BFF_60%,#D71920_100%)]"
			/>
		</footer>
	)
}
