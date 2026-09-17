"use client"

import type { Route } from "next"
import Link from "next/link"
import { FileValidationIcon, SignatureIcon, UserCheck01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { verifyDocumentPageHref } from "@/features/document-verification/lib/verify-document-url"
import { PillarsEnpVerifyQr } from "@/features/home/components/pillars-enp-verify-qr"
import { MotionEffect } from "@/features/home/ui/motion-effect"

/**
 * Proof-style outcome pillars — what every notarization must get right —
 * rather than pain-point cards about the old way.
 */
const pillars = [
	{
		icon: SignatureIcon,
		title: "Notarize in Minutes",
		description:
			"Join online or in person, every notarization is linked to a verified identity, securely recorded, and supported by a complete audit trail.",
		cta: "getStarted" as const,
	},
	{
		icon: UserCheck01Icon,
		title: "High-Volume Notarization",
		description:
			"QLegal gives you the secure infrastructure to notarize with confidence, support compliance, and scale with ease.",
		cta: "enterprise" as const,
	},
	{
		icon: FileValidationIcon,
		title: "Enterprise-Ready Integration",
		description:
			"Connect QLegal with your ERP, case management, or document management system through secure APIs. Automate notarization workflows while maintaining verifiable records, tamper-evident documents, and audit-ready transaction histories at scale.",
		cta: "api" as const,
	},
]

export function Problem() {
	return (
		<section id="pillars" className="relative overflow-hidden py-20 lg:py-28">
			<div className="relative z-10 mx-auto max-w-7xl px-4 min-[1920px]:max-w-[96rem] sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mb-12 grid gap-8 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-center lg:gap-10 xl:gap-14"
				>
					<div className="flex justify-center lg:justify-start">
						<PillarsEnpVerifyQr />
					</div>

					<div className="mx-auto max-w-3xl text-center">
						<p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">
							Built for transactions you can trust
						</p>
						<h2 className="mt-3 text-3xl font-bold tracking-tight lg:text-4xl xl:text-5xl">
							Every notarization is securely linked to a verified identity
						</h2>
						<p className="text-muted-foreground mt-4 text-base leading-relaxed lg:text-lg">
							From document upload to the notarized file, every step is authenticated, timestamped,
							and securely associated with the signers verified identity and corresponding notarial
							act.
						</p>
					</div>

					<div className="flex justify-center lg:justify-end">
						<Link
							href={verifyDocumentPageHref()}
							className={cn(
								buttonVariants({ size: "lg" }),
								"bg-primary text-primary-foreground hover:bg-primary/90 h-auto min-h-[7.5rem] w-full max-w-[15rem] flex-row gap-3 rounded-3xl px-5 py-6 text-center text-base leading-snug font-semibold whitespace-normal sm:max-w-[16rem] sm:text-lg"
							)}
						>
							<HugeiconsIcon
								icon={FileValidationIcon}
								className="size-8"
								strokeWidth={1.75}
								aria-hidden
							/>
							<span>Verify a QLegal Notarized Document</span>
						</Link>
					</div>
				</MotionEffect>

				<div className="grid gap-8 md:grid-cols-3 md:gap-10">
					{pillars.map((pillar, index) => (
						<MotionEffect
							key={pillar.title}
							inView
							fade
							slide={{ direction: "up", offset: 20 }}
							delay={index * 0.06}
							transition={{ duration: 0.45 }}
							className="border-border/60 border-t pt-6"
						>
							<div className="bg-primary/10 text-primary mb-5 flex size-11 items-center justify-center rounded-lg">
								<HugeiconsIcon icon={pillar.icon} strokeWidth={2} className="size-5" aria-hidden />
							</div>
							<h3 className="text-xl font-semibold tracking-tight">{pillar.title}</h3>
							<p
								className={cn(
									"text-muted-foreground mt-3 text-sm leading-relaxed",
									pillar.cta === "getStarted" ? "text-justify" : "text-left"
								)}
							>
								{pillar.description}{" "}
								{pillar.cta === "getStarted" ? (
									<Link
										href={"/register" as Route}
										className="text-primary font-medium decoration-solid decoration-from-font underline-offset-2 hover:opacity-90"
										style={{ textDecorationLine: "underline" }}
									>
										Let&apos;s Get Started
									</Link>
								) : null}
								{pillar.cta === "enterprise" ? (
									<>
										<a
											href="/talk-to-sales"
											className="text-primary font-medium decoration-solid decoration-from-font underline-offset-2 hover:opacity-90"
											style={{ textDecorationLine: "underline" }}
										>
											Request an Enterprise Demo
										</a>{" "}
										or{" "}
										<a
											href="/register?type=enterprise"
											className="text-primary font-medium decoration-solid decoration-from-font underline-offset-2 hover:opacity-90"
											style={{ textDecorationLine: "underline" }}
										>
											Explore QLegal for Business
										</a>
									</>
								) : null}
								{pillar.cta === "api" ? (
									<a
										href="/talk-to-sales"
										className="text-primary font-medium decoration-solid decoration-from-font underline-offset-2 hover:opacity-90"
										style={{ textDecorationLine: "underline" }}
									>
										Talk to Our API Team
									</a>
								) : null}
							</p>
						</MotionEffect>
					))}
				</div>
			</div>
		</section>
	)
}
