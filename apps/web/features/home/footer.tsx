"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"

import { Logo } from "@/core/components/logo"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"
import { env } from "@/env"

const NPC_SEAL_SRC = "/compliance/npc-dpo-dps-seal.png?v=2"
const NPC_SEAL_ALT =
	"National Privacy Commission DPO/DPS Registration Seal, valid until January 14, 2027"

/** Prefer in-app policy pages; allow env overrides for external hosting. */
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

const footerGroups = [
	{
		label: "Platform",
		items: [
			{ title: "How it works", href: "/#how-it-works" },
			{ title: "Solutions", href: "/#solutions" },
			{ title: "Book appointment", href: "/book-appointments" },
			{ title: "Verify document", href: "/verify/document" },
		],
	},
	{
		label: "Get started",
		items: [
			{ title: "Pricing", href: "/#get-started" },
			{ title: "Create account", href: "/register" },
			{ title: "Log in", href: "/login" },
			{ title: "Contact sales", href: "/talk-to-sales" },
		],
	},
	{
		label: "Compliance",
		items: [
			{
				title: "Supreme Court eNotary Rules",
				href: "https://sc.judiciary.gov.ph/enotary-services/enotarization-rules/",
			},
			{ title: "FAQs", href: "/#faqs" },
			{ title: "Privacy Policy", href: "/privacy-policy" },
			{ title: "Terms of Use", href: "/terms-of-use" },
		],
	},
]

const legalLinkClassName = cn(
	"inline-flex items-center rounded-md border border-primary/20 bg-primary/10 px-2.5 py-1",
	"text-primary text-xs font-medium transition-colors",
	"hover:border-primary/35 hover:bg-primary/15"
)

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
						sizes="80px"
						className="h-20 w-auto sm:h-[5.5rem]"
					/>
				</span>
			</DialogTrigger>
			<DialogContent className="gap-4 sm:max-w-md">
				<DialogHeader className="sm:text-left">
					<DialogTitle>NPC DPO/DPS Registration</DialogTitle>
					<DialogDescription>
						National Privacy Commission registration seal — valid through January 14, 2027.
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
		<footer className="bg-muted/30 border-t px-4 py-16 sm:px-6 lg:px-8">
			<div className="mx-auto max-w-7xl space-y-12">
				<div className="grid gap-10 md:grid-cols-[1.2fr_2fr]">
					<div className="space-y-4">
						<Logo href={"/" as Route} text="Quanby Legal" size="default" />
						<p className="text-muted-foreground max-w-sm text-sm leading-relaxed">
							Electronic notarization for the Philippines — verified identity, sealed documents, and
							Supreme Court–aligned workflows.
						</p>
					</div>

					<div className="grid gap-8 sm:grid-cols-3">
						{footerGroups.map(group => (
							<div key={group.label}>
								<h3 className="mb-4 text-sm font-semibold">{group.label}</h3>
								<ul className="space-y-3">
									{group.items.map(item => {
										const external = item.href.startsWith("http")
										const className =
											"text-muted-foreground hover:text-foreground text-sm transition-colors"
										return (
											<li key={`${group.label}-${item.href}`}>
												{external ? (
													<a
														href={item.href}
														target="_blank"
														rel="noopener noreferrer"
														className={className}
													>
														{item.title}
													</a>
												) : (
													<Link href={item.href as Route} className={className}>
														{item.title}
													</Link>
												)}
											</li>
										)
									})}
								</ul>
							</div>
						))}
					</div>
				</div>

				<div className="border-border/70 flex flex-col gap-5 border-t pt-8 sm:flex-row sm:items-center sm:justify-between">
					<div className="flex items-center gap-4">
						<NpcRegistrationSeal />
						<div className="space-y-1">
							<p className="text-foreground text-sm font-medium">
								Registered with the National Privacy Commission
							</p>
							<p className="text-muted-foreground text-xs leading-relaxed">
								DPO/DPS registration under the Data Privacy Act of 2012 (RA 10173). Valid through
								January 14, 2027.
							</p>
						</div>
					</div>

					<div className="flex flex-col gap-3 sm:items-end">
						<div className="flex flex-wrap gap-2">
							{legalLinks.map(link =>
								link.external ? (
									<a
										key={link.title}
										href={link.href}
										target="_blank"
										rel="noopener noreferrer"
										className={legalLinkClassName}
									>
										{link.title}
									</a>
								) : (
									<Link
										key={link.title}
										href={link.href as Route}
										className={legalLinkClassName}
									>
										{link.title}
									</Link>
								)
							)}
						</div>
						<p className="text-muted-foreground text-xs">
							&copy; {new Date().getFullYear()} Quanby Legal. All rights reserved.
						</p>
					</div>
				</div>
			</div>
		</footer>
	)
}
