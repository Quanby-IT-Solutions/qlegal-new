"use client"

import { MotionEffect } from "@/features/home/ui/motion-effect"

const highlights = [
	{
		index: "01",
		label: "Hyperledger Fabric",
		detail: "Proprietary permissioned ledger — not a public chain.",
	},
	{
		index: "02",
		label: "Tamper-proof integrity",
		detail: "Immutable audit trails for every notarized document.",
	},
	{
		index: "03",
		label: "Cryptographic verification",
		detail: "Confidentiality with full regulatory compliance.",
	},
] as const

export function Security() {
	return (
		<section
			id="security"
			className="bg-background relative overflow-hidden py-20 lg:py-28"
			aria-labelledby="security-title"
		>
			<div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-[var(--brand-red)]/50 to-transparent" />
			<div className="from-primary/5 via-background pointer-events-none absolute inset-0 bg-linear-to-br to-[rgb(186,19,24)]/5" />

			<div className="relative z-10 mx-auto grid max-w-7xl gap-14 px-4 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-end lg:gap-20 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="max-w-2xl"
				>
					<p className="text-xs font-semibold tracking-[0.22em] text-[var(--brand-red)] uppercase">
						Security
					</p>
					<h2
						id="security-title"
						className="mt-4 text-3xl font-bold tracking-tight text-balance text-[var(--brand-navy)] sm:text-4xl lg:text-5xl dark:text-white"
					>
						Enterprise-Grade Private Blockchain Security
					</h2>
					<div className="mt-5 flex items-center gap-3">
						<span className="h-px w-10 bg-[var(--brand-red)]" aria-hidden />
						<span className="text-muted-foreground text-xs font-medium tracking-[0.16em] uppercase">
							Private · Permissioned · Verifiable
						</span>
					</div>
					<p className="text-muted-foreground mt-6 text-base leading-relaxed sm:text-lg">
						NotarioPH is secured by a proprietary, permissioned blockchain built on Hyperledger
						Fabric, a private/permissioned enterprise blockchain platform. This architecture
						provides tamper-proof document integrity, immutable audit trails, and cryptographic
						verification while ensuring complete data privacy and regulatory compliance.
					</p>
					<p className="text-muted-foreground mt-4 text-base leading-relaxed sm:text-lg">
						Unlike public blockchains, our private blockchain infrastructure enables secure, Supreme
						Court-accredited electronic notarization with full API customizability and white-label
						portal support — delivering the highest standards of confidentiality, security, and
						legal validity for every transaction.
					</p>
				</MotionEffect>

				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 20 }}
					delay={0.08}
					transition={{ duration: 0.5 }}
				>
					<ul className="border-border/70 divide-border/70 divide-y border-y">
						{highlights.map(item => (
							<li key={item.label} className="flex gap-5 py-6 first:pt-5 last:pb-5 sm:gap-6">
								<span
									className="pt-0.5 font-mono text-xs font-medium tracking-wider text-[var(--brand-red)] tabular-nums"
									aria-hidden
								>
									{item.index}
								</span>
								<div className="min-w-0">
									<p className="font-semibold tracking-tight text-[var(--brand-navy)] dark:text-white">
										{item.label}
									</p>
									<p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
										{item.detail}
									</p>
								</div>
							</li>
						))}
					</ul>
				</MotionEffect>
			</div>
		</section>
	)
}
