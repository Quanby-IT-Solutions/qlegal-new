"use client"

import type { Route } from "next"
import Link from "next/link"
import { FileValidationIcon, SignatureIcon, UserCheck01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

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
			"Wether online online or in-person, every notarization is linked to a verified idnetity, securely recorded and encrypted with a complete audit trail.",
		cta: "getStarted" as const,
	},
	{
		icon: UserCheck01Icon,
		title: "Build for High Volume Notarization",
		description:
			"Wether your an ENP managing daily notarizations or an organization processing thousands of documents, Quanby Legal provides the secire infrastracture to notarize with confidence, maintain compliance and scale your operations.",
		cta: "enterprise" as const,
	},
	{
		icon: FileValidationIcon,
		title: "Enterprise Ready Integration",
		description:
			"Connect Quanby Legal to your ERP, case management or document management system through secure APIs. Automate notarization workflows while generating verifiable records, tamper evident documents, and audit ready transactions at scale.",
		cta: "api" as const,
	},
]

export function Problem() {
	return (
		<section id="pillars" className="relative overflow-hidden py-20 lg:py-28">
			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-12 max-w-3xl text-center"
				>
					<p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">
						Built for transactions that demands certainty
					</p>
					<h2 className="mt-3 text-3xl font-bold tracking-tight lg:text-5xl">
						Every notarization is securely linked to a verified identity
					</h2>
					<p className="text-muted-foreground mt-4 text-lg">
						From document upload to the notarized file, every step is authenticated, timestamped,
						and securely associated with the signers verified identity and corresponding notarial
						act.
					</p>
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
							<p className="text-muted-foreground mt-3 text-justify text-sm leading-relaxed">
								{pillar.description}{" "}
								{pillar.cta === "getStarted" ? (
									<Link
										href={"/register" as Route}
										className="text-primary font-medium decoration-solid decoration-from-font underline-offset-2 hover:opacity-90"
										style={{ textDecorationLine: "underline" }}
									>
										Lets get started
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
											href="#get-started"
											className="text-primary font-medium decoration-solid decoration-from-font underline-offset-2 hover:opacity-90"
											style={{ textDecorationLine: "underline" }}
										>
											Join Quanby Legal For Enterprise
										</a>
									</>
								) : null}
								{pillar.cta === "api" ? (
									<a
										href="/talk-to-sales"
										className="text-primary font-medium decoration-solid decoration-from-font underline-offset-2 hover:opacity-90"
										style={{ textDecorationLine: "underline" }}
									>
										Explore with out Quanby Legal API Team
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
