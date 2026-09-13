"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { FacebookIcon, LinkedinIcon, YoutubeIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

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
import { NotarioPhLogo } from "@/features/home/notarioph-logo"
import { MotionEffect } from "@/features/home/ui/motion-effect"
import { env } from "@/env"

const NPC_SEAL_SRC = "/compliance/npc-dpo-dps-seal.png?v=2"
const NPC_SEAL_ALT =
	"National Privacy Commission DPO/DPS Registration Seal, valid until January 14, 2027"
const COPYRIGHT_YEAR = 2026

const navLinks = [
	{ title: "Services", href: "/#services" },
	{ title: "How It Works", href: "/#how-it-works" },
	{ title: "Notarize Options", href: "/#notarize-options" },
	{ title: "Network", href: "/#network" },
	{ title: "Partners", href: "/#partners" },
	{ title: "FAQs", href: "/#faqs" },
	{ title: "Contact", href: "/#contact" },
] as const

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
		label: "Facebook - NotarioPH",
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
	"alternateName": ["Quanby Solutions Inc.", "Quanby Legal"],
	"email": "inquiries@quanbyit.com",
	"url": env.NEXT_PUBLIC_APP_URL.replace(/\/$/, ""),
	"logo": `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/notarioph-primary-logo.png`,
	"sameAs": socialLinks.map(link => link.href),
}

function NpcRegistrationSeal({ className }: { className?: string }) {
	return (
		<Dialog>
			<DialogTrigger
				type="button"
				className={cn(
					"group focus-visible:ring-ring inline-flex shrink-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
					className
				)}
				aria-label="View National Privacy Commission DPO/DPS registration seal"
			>
				<span className="inline-flex rounded-lg border border-black/10 bg-white p-2 shadow-sm transition-[transform,box-shadow] group-hover:scale-[1.02] group-hover:shadow-md">
					<Image
						src={NPC_SEAL_SRC}
						alt={NPC_SEAL_ALT}
						width={435}
						height={573}
						sizes="64px"
						className="h-16 w-auto"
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

export function Footer() {
	return (
		<footer id="contact" className="bg-background overflow-x-clip border-t px-4 py-12 sm:px-6 lg:px-8">
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
			/>
			<div className="mx-auto max-w-7xl space-y-10">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5, ease: "easeOut" }}
					className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between"
				>
					<div className="max-w-sm space-y-3">
						<div className="inline-flex rounded-xl border border-[var(--brand-navy)]/10 bg-white px-3 py-2 dark:border-white/10 dark:bg-white/95">
							<NotarioPhLogo href={"/" as Route} size="default" variant="header" />
						</div>
						<p className="text-muted-foreground text-sm leading-relaxed">
							Digital. Secure. Trusted. Electronic notarization for the Philippines.
						</p>
					</div>

					<div className="space-y-5">
						<nav className="flex flex-wrap gap-x-6 gap-y-2">
							{navLinks.map(link => (
								<Link
									key={link.href}
									href={link.href as Route}
									className="text-muted-foreground hover:text-foreground text-sm font-medium transition-colors"
								>
									{link.title}
								</Link>
							))}
						</nav>
						<div className="flex items-center gap-2">
							{socialLinks.map(link => (
								<a
									key={link.href}
									href={link.href}
									target="_blank"
									rel="noopener noreferrer"
									aria-label={link.label}
									className="border-border/70 text-muted-foreground hover:text-foreground hover:border-[var(--brand-royal)]/40 flex size-9 items-center justify-center rounded-full border transition-[transform,colors,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-sm"
								>
									<HugeiconsIcon icon={link.icon} strokeWidth={2} className="size-4" aria-hidden />
								</a>
							))}
						</div>
					</div>
				</MotionEffect>

				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 18 }}
					delay={0.06}
					transition={{ duration: 0.45, ease: "easeOut" }}
				>
					<div className="border-border/70 flex flex-col gap-5 border-t pt-8 sm:flex-row sm:items-center sm:justify-between">
						<div className="flex items-center gap-3">
							<NpcRegistrationSeal />
							<p className="text-muted-foreground text-xs leading-relaxed">
								&copy; {COPYRIGHT_YEAR} NotarioPH. All rights reserved.
							</p>
						</div>

						<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
							<span className="text-muted-foreground text-[0.65rem] font-semibold tracking-[0.18em] uppercase">
								People · Documents · Opportunities
							</span>
							{legalLinks.map(link =>
								link.external ? (
									<a
										key={link.title}
										href={link.href}
										target="_blank"
										rel="noopener noreferrer"
										className="text-muted-foreground hover:text-foreground text-xs transition-colors"
									>
										{link.title}
									</a>
								) : (
									<Link
										key={link.title}
										href={link.href as Route}
										className="text-muted-foreground hover:text-foreground text-xs transition-colors"
									>
										{link.title}
									</Link>
								)
							)}
						</div>
					</div>
				</MotionEffect>
			</div>
		</footer>
	)
}
