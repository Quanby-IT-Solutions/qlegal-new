"use client"

import type { Route } from "next"
import Link from "next/link"

import { Logo } from "@/core/components/logo"
import { env } from "@/env"

/** Prefer in-app policy pages; allow env overrides for external hosting. */
const legalLinks = [
	{
		title: "Privacy policy",
		href: (env.NEXT_PUBLIC_PRIVACY_URL || "/privacy-policy") as Route | string,
		external: Boolean(env.NEXT_PUBLIC_PRIVACY_URL),
	},
	{
		title: "Terms of use",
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
		],
	},
]

export function Footer() {
	return (
		<footer className="bg-muted/30 border-t px-4 py-16 sm:px-6 lg:px-8">
			<div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-[1.2fr_2fr]">
				<div className="space-y-4">
					<Logo href={"/" as Route} text="Quanby Legal" size="default" />
					<p className="text-muted-foreground max-w-sm text-sm leading-relaxed">
						Electronic notarization for the Philippines — verified identity, sealed documents, and
						Supreme Court–aligned workflows.
					</p>
					<p className="text-muted-foreground text-xs">
						&copy; {new Date().getFullYear()} Quanby Legal. All rights reserved.
					</p>
					{legalLinks.length > 0 ? (
						<div className="flex flex-wrap gap-x-4 gap-y-2">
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
					) : null}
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
				</div>
			</div>
		</footer>
	)
}
