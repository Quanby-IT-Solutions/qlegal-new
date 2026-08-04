"use client"

import type { Route } from "next"
import Link from "next/link"

import { NotarioPhLogo } from "@/features/home/notarioph-logo"
import { PoweredByQuanby } from "@/features/home/powered-by-quanby"

const footerGroups = [
	{
		label: "Platform",
		items: [
			{ title: "Book appointment", href: "/book-appointments" },
			{ title: "Verify document", href: "/verify/document" },
		],
	},
	{
		label: "Account",
		items: [
			{ title: "Sign in", href: "/login" },
			{ title: "Create account", href: "/register" },
			{ title: "Dashboard", href: "/dashboard" },
		],
	},
	{
		label: "Compliance",
		items: [
			{
				title: "Supreme Court eNotary Rules",
				href: "https://sc.judiciary.gov.ph/enotary-services/enotarization-rules/",
			},
			{ title: "DICT National PKI", href: "https://dict.gov.ph/pnpki" },
			{ title: "DOCONCHAIN", href: "https://doconchain.com" },
		],
	},
	{
		label: "Contact",
		items: [
			{ title: "inquiries@quanbyit.com", href: "mailto:inquiries@quanbyit.com" },
			{ title: "Contact section", href: "/#contact" },
		],
	},
]

export function Footer() {
	return (
		<footer className="bg-muted/30 border-t px-4 py-16 sm:px-6 lg:px-8">
			<div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-[1.2fr_2fr]">
				<div className="space-y-4">
					<NotarioPhLogo href={"/" as Route} size="lg" />
					<p className="text-muted-foreground max-w-sm text-sm leading-relaxed">
						NotarialPH — electronic notarization for the Philippines. Secure appointments, signing,
						registers, and compliance workflows.
					</p>
					<p className="text-muted-foreground text-xs">
						&copy; {new Date().getFullYear()} NotarialPH. All rights reserved.
					</p>
					<PoweredByQuanby className="pt-1" />
				</div>

				<div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
					{footerGroups.map(group => (
						<div key={group.label}>
							<h3 className="mb-4 text-sm font-semibold">{group.label}</h3>
							<ul className="space-y-3">
								{group.items.map(item => {
									const external = item.href.startsWith("http")
									const mail = item.href.startsWith("mailto:")
									const className =
										"text-muted-foreground hover:text-foreground text-sm transition-colors"
									return (
										<li key={item.href}>
											{external || mail ? (
												<a
													href={item.href}
													target={external ? "_blank" : undefined}
													rel={external ? "noopener noreferrer" : undefined}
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
