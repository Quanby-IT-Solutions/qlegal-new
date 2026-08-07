"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"

import { Logo } from "@/core/components/logo"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/core/components/ui/dialog"
import { env } from "@/env"

/** Legal links are env-driven (same pattern as settings) — rendered only when configured. */
const legalLinks = [
	{ title: "Privacy policy", href: env.NEXT_PUBLIC_PRIVACY_URL },
	{ title: "Terms of service", href: env.NEXT_PUBLIC_TERMS_URL },
].filter((link): link is { title: string; href: string } => Boolean(link.href))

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
			{ title: "Contact sales", href: "/#contact" },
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
		],
	},
]

export function Footer() {
	return (
		<footer className="bg-muted/30 border-t px-4 py-16 sm:px-6 lg:px-8">
			<div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-[1.2fr_2fr]">
				<div className="space-y-4">
					<div className="flex items-center gap-4">
						<Logo href={"/" as Route} text="Quanby Legal" size="default" />
						<Dialog>
							<DialogTrigger
								aria-label="View National Privacy Commission DPO/DPS registered seal"
								className="inline-flex rounded-md transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
							>
								<Image
									src="/dpo-seal-v2.png"
									alt="National Privacy Commission DPO/DPS registered seal"
									width={72}
									height={94}
									className="h-auto w-14 sm:w-16"
								/>
							</DialogTrigger>
							<DialogContent className="bg-background/95 max-w-[calc(100vw-2rem)] p-6 sm:max-w-lg">
								<DialogTitle className="sr-only">
									National Privacy Commission DPO/DPS registered seal
								</DialogTitle>
								<Image
									src="/dpo-seal-v2.png"
									alt="National Privacy Commission DPO/DPS registered seal"
									width={621}
									height={811}
									className="mx-auto h-auto max-h-[80vh] w-auto max-w-full"
									priority={false}
								/>
							</DialogContent>
						</Dialog>
					</div>
					<p className="text-muted-foreground max-w-sm text-sm leading-relaxed">
						Electronic notarization for the Philippines — verified identity, sealed documents, and
						Supreme Court–aligned workflows.
					</p>
					<p className="text-muted-foreground text-xs">
						&copy; {new Date().getFullYear()} Quanby Legal. All rights reserved.
					</p>
					{legalLinks.length > 0 ? (
						<div className="flex flex-wrap gap-x-4 gap-y-2">
							{legalLinks.map(link => (
								<a
									key={link.title}
									href={link.href}
									target="_blank"
									rel="noopener noreferrer"
									className="text-muted-foreground hover:text-foreground text-xs transition-colors"
								>
									{link.title}
								</a>
							))}
						</div>
					) : null}
				</div>

				<div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
					{footerGroups.map(group => (
						<div key={group.label}>
							<h3 className="mb-4 text-sm font-semibold">{group.label}</h3>
							<ul className="space-y-3">
								{group.items.map(item => {
									const external = item.href.startsWith("http")
									const className =
										"text-muted-foreground hover:text-foreground text-sm transition-colors"
									return (
										<li key={item.href}>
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
					<div>
						<h3 className="mb-4 text-sm font-semibold">Contact Information</h3>
						<ul className="text-muted-foreground space-y-3 text-sm">
							<li>Quanby Solutions, Inc.</li>
							<li>Quanby Legal</li>
							<li>
								Contact Support:{" "}
								<a href="mailto:support@quanbyit.com" className="hover:text-foreground transition-colors">
									support@quanbyit.com
								</a>
							</li>
							<li>
								Contact DPO:{" "}
								<a href="mailto:dpo@quanbyit.com" className="hover:text-foreground transition-colors">
									dpo@quanbyit.com
								</a>
							</li>
						</ul>
					</div>
				</div>
			</div>
		</footer>
	)
}
