"use client"

import type { Route } from "next"
import Link from "next/link"
import {
	ArrowRight01Icon,
	FileValidationIcon,
	SignatureIcon,
	UserCheck01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { MotionEffect } from "@/features/home/ui/motion-effect"

/**
 * NotarioPH by QLegal outcome band — asymmetric light layout + stacked rows.
 * Distinct from QLegal’s centered three-column icon grid.
 */
const pillars = [
	{
		icon: SignatureIcon,
		title: "Notarize in Minutes",
		description:
			"Whether online or in person, every notarization is linked to a verified identity, securely recorded, and supported by a complete audit trail.",
		ctas: [{ href: "/register" as Route, label: "Let's Get Started", external: false }],
	},
	{
		icon: UserCheck01Icon,
		title: "Built for High-Volume Notarization",
		description: `Whether you're an ENP handling daily transactions or an organization processing thousands of documents, ${brand.name} gives you the secure infrastructure to notarize with confidence, support compliance, and scale with ease.`,
		ctas: [
			{ href: "/talk-to-sales", label: "Request an Enterprise Demo", external: true },
			{
				href: "/business-electronic-notarization",
				label: `Explore ${brand.name} for Enterprise`,
				external: true,
			},
		],
	},
	{
		icon: FileValidationIcon,
		title: "Enterprise-Ready Integration",
		description: `Connect ${brand.name} with your ERP, case management, or document management system through secure APIs. Automate notarization workflows while maintaining verifiable records, tamper-evident documents, and audit-ready transaction histories at scale.`,
		ctas: [{ href: "/talk-to-sales", label: "Talk to Our API Team", external: true }],
	},
]

export function Problem() {
	return (
		<section
			id="pillars"
			className="bg-background relative overflow-hidden py-16 lg:py-24"
			aria-labelledby="pillars-title"
		>
			<div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-[var(--brand-red)]/50 to-transparent" />

			<div className="relative z-10 mx-auto grid max-w-7xl gap-12 px-4 min-[1920px]:max-w-[112rem] min-[1920px]:px-12 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-16 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:px-8 xl:max-w-[88rem] 2xl:max-w-[100rem] 2xl:px-10">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="lg:sticky lg:top-28 lg:self-start"
				>
					<p className="text-xs font-semibold tracking-[0.22em] text-[var(--brand-red)] uppercase">
						{brand.name} certainty
					</p>
					<h2
						id="pillars-title"
						className="mt-4 text-3xl font-bold tracking-tight text-balance text-[var(--brand-navy)] sm:text-4xl lg:text-5xl dark:text-white"
					>
						Every notarization is securely linked to a verified identity
					</h2>
					<p className="text-muted-foreground mt-5 max-w-md text-base leading-relaxed">
						From document upload to the notarized file, every step is authenticated, timestamped,
						and securely associated with the signer&apos;s verified identity and corresponding
						notarial act.
					</p>
					<div className="mt-8 flex items-center gap-3">
						<span className="h-px w-10 bg-[var(--brand-red)]" aria-hidden />
						<span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
							Digital. Secure. Trusted.
						</span>
					</div>
				</MotionEffect>

				<ol className="space-y-0">
					{pillars.map((pillar, index) => (
						<MotionEffect
							key={pillar.title}
							inView
							fade
							slide={{ direction: "up", offset: 18 }}
							delay={index * 0.06}
							transition={{ duration: 0.45 }}
							className="border-border/70 border-t py-8 first:border-t-0 first:pt-0 last:pb-0"
						>
							<li className="flex gap-5 sm:gap-6">
								<div className="flex flex-col items-center gap-3 pt-1">
									<span className="border-border text-muted-foreground flex size-10 items-center justify-center rounded-full border bg-white text-sm font-semibold tabular-nums dark:bg-white/5">
										{String(index + 1).padStart(2, "0")}
									</span>
									{index < pillars.length - 1 ? (
										<span className="bg-border hidden h-full w-px grow sm:block" aria-hidden />
									) : null}
								</div>
								<div className="min-w-0 flex-1">
									<div className="mb-3 flex items-center gap-3">
										<div className="flex size-9 items-center justify-center rounded-md bg-[var(--brand-red)]/10 text-[var(--brand-red)]">
											<HugeiconsIcon
												icon={pillar.icon}
												strokeWidth={2}
												className="size-4"
												aria-hidden
											/>
										</div>
										<h3 className="text-lg font-semibold tracking-tight text-[var(--brand-navy)] sm:text-xl dark:text-white">
											{pillar.title}
										</h3>
									</div>
									<p className="text-muted-foreground text-sm leading-relaxed sm:text-[0.95rem]">
										{pillar.description}
									</p>
									<div className="mt-4 flex flex-wrap gap-2">
										{pillar.ctas.map(cta =>
											cta.external ? (
												<a
													key={cta.label}
													href={cta.href}
													className={cn(
														buttonVariants({ variant: "outline", size: "sm" }),
														"border-[var(--brand-navy)]/20 text-[var(--brand-navy)] hover:bg-[var(--brand-navy)]/5 dark:border-white/20 dark:text-white dark:hover:bg-white/10"
													)}
												>
													{cta.label}
													<HugeiconsIcon
														icon={ArrowRight01Icon}
														className="size-3.5"
														strokeWidth={2}
													/>
												</a>
											) : (
												<Link
													key={cta.label}
													href={cta.href}
													className={cn(
														buttonVariants({ size: "sm" }),
														"bg-[var(--brand-navy)] text-white hover:bg-[var(--brand-navy)]/90"
													)}
												>
													{cta.label}
													<HugeiconsIcon
														icon={ArrowRight01Icon}
														className="size-3.5"
														strokeWidth={2}
													/>
												</Link>
											)
										)}
									</div>
								</div>
							</li>
						</MotionEffect>
					))}
				</ol>
			</div>
		</section>
	)
}
