"use client"

import {
	Calendar03Icon,
	CheckmarkBadge01Icon,
	File02Icon,
	SignatureIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { MotionEffect } from "@/features/home/ui/motion-effect"

/**
 * Four steps, mirroring the client workflow described in the FAQ.
 * CTA lives in pricing / final CTA — this section is the product story only.
 */
const steps = [
	{
		icon: File02Icon,
		title: "Upload Your Document",
		description:
			"Upload your signed or unsigned document. Select if In Person Electronic Notary Public (IEN) or Remote Electronic Notary Public (REN). Select the type of document for notarization. Click submit and an available Electronic Notary Public will review the document and provide you a quote.",
	},
	{
		icon: Calendar03Icon,
		title: "Review and Pay",
		description:
			"Review the quotation provided by the Electronic Notary Public. If you have any questions, send a message to the Electronic Notary Public. Once you are satisfied with the quoted fees, accept the quotation and proceed to payment. Fund your transaction by cash or online payment options.",
	},
	{
		icon: SignatureIcon,
		title: "Verify and Sign",
		description:
			"Once your payment is confirmed, complete the identity verification process including eKTC and a liveness check. After verification, you'll recieve a link to sign the designated fields during your In Person Electronic Notary Public (IEN) or Remote Electronic Notary Public (REN) session. Before signing, ensure you have read, understood and agree to the contents of the document.",
	},
	{
		icon: CheckmarkBadge01Icon,
		title: "Recieve Your Notarized Document",
		description:
			"After your document has been signed and your identity verified, the Electronic Notary Public will complete the notarization. The notarized document will be securely sync to the SCP registry. once notarization is complete, you can download your notarized document anytime from your account.",
	},
]

export function HowItWorks() {
	return (
		<section id="how-it-works" className="relative overflow-hidden py-20 lg:py-28">
			<div className="from-background via-primary/5 absolute inset-0 bg-linear-to-br to-pink-500/5" />
			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-12 max-w-3xl text-center"
				>
					<p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">
						How it works
					</p>
					<h2 className="mt-3 text-3xl font-bold tracking-tight lg:text-5xl">
						Get a legally secured document in minutes
					</h2>
					<p className="text-muted-foreground mt-4 text-justify text-lg">
						No office visits No printing. No couriers. Complete the entire notarization process in
						your browser, anytime 24/7.
					</p>
				</MotionEffect>

				<ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
					{steps.map((step, index) => (
						<li key={step.title} className="flex">
							<MotionEffect
								inView
								fade
								slide={{ direction: "up", offset: 20 }}
								delay={index * 0.06}
								transition={{ duration: 0.45 }}
								className="group bg-background/80 hover:border-primary/30 hover:shadow-primary/10 w-full rounded-lg border p-6 shadow-sm backdrop-blur transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
							>
								<div className="mb-5 flex items-center gap-3">
									<div className="bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground flex size-11 items-center justify-center rounded-lg transition-colors duration-300">
										<HugeiconsIcon
											icon={step.icon}
											strokeWidth={2}
											className="size-5 transition-transform duration-300 group-hover:scale-110"
											aria-hidden
										/>
									</div>
									<span
										className="text-muted-foreground/40 group-hover:text-primary/45 text-3xl font-bold tabular-nums transition-colors duration-300"
										aria-hidden
									>
										{index + 1}
									</span>
								</div>
								<h3 className="text-lg font-semibold">{step.title}</h3>
								<p className="text-muted-foreground mt-2 text-justify text-sm leading-relaxed">
									{step.description}
								</p>
							</MotionEffect>
						</li>
					))}
				</ol>
			</div>
		</section>
	)
}
