import type { ReactNode } from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { LandingNotarizeButton } from "@/features/home/components/landing-notarize-button"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const stories: Array<{
	image: string
	alt: string
	content: ReactNode
}> = [
	{
		image: "/about/qlegal1.jpg",
		alt: "QLegal secure digital notarization and identity verification platform",
		content: (
			<>
				<h3 className="text-primary text-3xl font-bold tracking-tight sm:text-3xl">
					Every Signature. Verified. Every Document. Trusted.
				</h3>
				<h4 className="mt-7 text-xl font-bold tracking-tight sm:text-2xl">
					Who signed this document? Was it really them?
				</h4>
				<p className="text-muted-foreground mt-4 text-justify text-sm leading-relaxed sm:text-lg">
					With QLegal, identity and signatures are verified through a secure, traceable notarization
					process giving you confidence in who signed, what they signed, and when they signed it.
				</p>
			</>
		),
	},
	{
		image: "/about/qlegal2.jpg",
		alt: "Business team completing a secure digital transaction with QLegal",
		content: (
			<>
				<h3 className="text-primary text-3xl font-bold tracking-tight sm:text-3xl">
					Secure Your Business. Build Trust with QLegal.
				</h3>
				<p className="text-muted-foreground mt-5 text-justify text-sm leading-relaxed sm:text-lg">
					Customers expect convenience. They want to sign, verify, and complete transactions
					digitally without unnecessary trips to your office.
				</p>
				<p className="text-muted-foreground mt-4 text-justify text-sm leading-relaxed sm:text-lg">
					QLegal helps your business move at the speed of the digital economy, combining secure
					identity verification, electronic signatures, and notarization into a seamless digital
					experience.
				</p>
				<p className="mt-4 text-sm leading-relaxed font-semibold sm:text-lg">
					Evolve your transactions. Strengthen trust. Stay ahead with QLegal.
				</p>
			</>
		),
	},
	{
		image: "/about/qlegal3.jpg",
		alt: "QLegal pioneering trusted digital notarization in the Philippines",
		content: (
			<>
				<h3 className="text-primary text-3xl font-bold tracking-tight sm:text-3xl">
					Pioneering the Future of Digital Trust
				</h3>
				<p className="text-muted-foreground mt-5 text-justify text-sm leading-relaxed sm:text-lg">
					As one of the first Supreme Court-accredited Electronic Notarization Facilities in the
					Philippines, QLegal is helping redefine how trust is built in the digital economy.
				</p>
				<p className="text-muted-foreground mt-4 text-justify text-sm leading-relaxed sm:text-lg">
					By bringing notarization online, QLegal goes beyond convenience combining identity
					verification, secure electronic signatures, and electronic notarization to help businesses
					know who they are dealing with, confidently complete transactions, and protect every
					agreement with trusted, verifiable records.
				</p>
				<p className="mt-4 text-sm leading-relaxed font-semibold sm:text-lg">
					The future of notarization is digital. The future of trust is QLegal.
				</p>
			</>
		),
	},
	{
		image: "/about/qlegal4.jpg",
		alt: "Technology and Electronic Notaries Public working together through QLegal",
		content: (
			<>
				<h3 className="text-primary text-3xl font-bold tracking-tight sm:text-3xl">
					Technology Verifies. Humans Build Trust.
				</h3>
				<p className="text-muted-foreground mt-5 text-justify text-sm leading-relaxed sm:text-lg">
					QLegal combines AI-powered identity verification with trusted Supreme Court of the
					Philippines Commissioned Electronic Notaries Public (ENPs). Technology makes verification
					scalable, while ENPs provide the human judgment and professional accountability at the
					heart of every notarization.
				</p>
				<p className="mt-4 text-sm leading-relaxed font-semibold sm:text-lg">
					Digital trust, powered by technology and secured by people.
				</p>
			</>
		),
	},
	{
		image: "/about/qlegal7.jpg",
		alt: "Trusted Electronic Notaries Public supporting secure digital verification",
		content: (
			<>
				<h3 className="text-primary text-3xl font-bold tracking-tight sm:text-3xl">
					Human Trust, Powered by Technology
				</h3>
				<p className="text-muted-foreground mt-5 text-justify text-sm leading-relaxed sm:text-lg">
					Technology enables scale. Trusted ENPs provide confidence.
				</p>
				<p className="text-muted-foreground mt-4 text-justify text-sm leading-relaxed sm:text-lg">
					QLegal combines secure digital verification with the professional judgment of Electronic
					Notaries Public (ENPs). Every notarization is supported by a trusted human professional
					who helps establish identity, confirm intent, and perform the notarial act in accordance
					with applicable requirements.
				</p>
			</>
		),
	},
	{
		image: "/about/qlegal5.jpg",
		alt: "QLegal compliance and trust controls for digital transactions",
		content: (
			<>
				<h3 className="text-primary text-3xl font-bold tracking-tight sm:text-3xl">
					Defining What Matters: Trust in Every Digital Transaction
				</h3>
				<p className="text-muted-foreground mt-5 text-justify text-sm leading-relaxed sm:text-lg">
					QLegal is built around a simple mission: make critical transactions more secure,
					verifiable, and trustworthy in the digital economy.
				</p>
				<p className="text-muted-foreground mt-4 text-justify text-sm leading-relaxed sm:text-lg">
					Electronic notarization is more than moving a signature online. It is about establishing
					who signed, what they signed, when they signed, and whether the transaction can be
					trusted.
				</p>
			</>
		),
	},
	{
		image: "/about/qlegal6.jpg",
		alt: "QLegal compliance controls for electronic notarization",
		content: (
			<>
				<h3 className="text-primary text-3xl font-bold tracking-tight sm:text-3xl">
					Compliance at the Core
				</h3>
				<p className="mt-5 text-sm leading-relaxed font-semibold sm:text-lg">
					Trust starts with compliance.
				</p>
				<p className="text-muted-foreground mt-4 text-justify text-sm leading-relaxed sm:text-lg">
					QLegal is designed around applicable Philippine laws, Supreme Court rules, electronic
					notarization requirements, and data protection standards. Compliance is embedded into the
					platform from identity verification and electronic signing to notarization records and
					audit trails.
				</p>
			</>
		),
	},
	{
		image: "/about/qlegal8.jpg",
		alt: "QLegal protecting identities, signatures, and electronic documents",
		content: (
			<>
				<h3 className="text-primary text-3xl font-bold tracking-tight sm:text-3xl">
					Built to Protect What Matters
				</h3>
				<p className="mt-5 text-sm leading-relaxed font-semibold sm:text-lg">
					Your identity, signature, and documents deserve more than a digital checkbox.
				</p>
				<p className="text-muted-foreground mt-4 text-justify text-sm leading-relaxed sm:text-lg">
					QLegal helps protect businesses and individuals against impersonation, forgery,
					unauthorized changes, and disputes through identity verification, secure electronic
					signatures, digital notarial seals, tamper-evident records, and verifiable audit trails.
				</p>
			</>
		),
	},
	{
		image: "/about/qlegal9.jpg",
		alt: "QLegal infrastructure for trusted digital transactions",
		content: (
			<>
				<h3 className="text-primary text-3xl font-bold tracking-tight sm:text-3xl">
					Electronic Notarization Is Just the Beginning
				</h3>
				<p className="mt-5 text-sm leading-relaxed font-semibold sm:text-lg">
					QLegal is building the infrastructure for trusted digital transactions.
				</p>
				<p className="text-muted-foreground mt-4 text-justify text-sm leading-relaxed sm:text-lg">
					From individuals and professionals to businesses and organizations, QLegal brings IEN and
					REN into a seamless digital experience making notarization more accessible while creating
					a stronger foundation for trust across the digital economy.
				</p>
			</>
		),
	},
]

export function WhyQLegal() {
	return (
		<section
			id="why-qlegal"
			aria-labelledby="why-qlegal-heading"
			className="relative scroll-mt-20 overflow-hidden pt-20 pb-0 lg:pt-28"
		>
			<div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<div className="mx-auto max-w-4xl text-center">
					<h2
						id="why-qlegal-heading"
						className="inline-block bg-linear-to-r from-[rgb(91,26,128)] to-[rgb(233,30,140)] bg-clip-text pb-1 text-3xl leading-tight font-bold tracking-tight text-transparent sm:text-4xl lg:text-5xl"
					>
						Why QLegal?
					</h2>
					<div className="text-muted-foreground mt-6 space-y-4 text-justify text-base leading-relaxed sm:text-lg">
						<p>
							<strong className="text-primary font-bold">Quanby Legal or QLegal</strong> is a secure
							digital legal platform dedicated to making electronic notarization and legal document
							services more accessible, efficient, and trustworthy. As a platform designed to
							support electronic notarization, QLegal is committed to upholding the highest
							standards of security, identity verification, and legal compliance.
						</p>
						<p>
							Our Electronic Notarization Facility (ENF) is accredited by the Supreme Court of the
							Philippines, allowing Electronic Notaries Public (ENPs) to perform electronic notarial
							acts in accordance with the Rules on Electronic Notarization. This accreditation
							demonstrates that our platform meets the technical, security, and operational
							requirements established by the Supreme Court for electronic notarization services.
						</p>
						<p>
							With advanced identity verification, secure document handling, multi-factor
							authentication, and encrypted digital workflows, QLegal helps ensure that
							electronically notarized documents are authentic, tamper-evident, and legally
							recognized under Philippine law.
						</p>
						<p>
							Whether you&apos;re an individual, enterprise, or legal professional, QLegal provides
							a reliable and convenient way to complete legally compliant electronic notarization
							anytime and anywhere, while maintaining the integrity and confidentiality of every
							transaction.
						</p>
					</div>
				</div>

				<div className="mt-20 space-y-16 lg:space-y-24">
					{stories.map((story, index) => (
						<MotionEffect
							key={story.image}
							data-testid="why-qlegal-row"
							inView
							fade
							slide={{ direction: "up", offset: 24 }}
							delay={(index % 3) * 0.06}
							transition={{ duration: 0.5 }}
							className="grid items-center gap-8 lg:grid-cols-2 lg:gap-14"
						>
							<div
								className={cn(
									"relative mx-auto aspect-square w-full max-w-xl min-w-0 overflow-hidden rounded-2xl border shadow-sm",
									index % 2 === 1 && "lg:order-2"
								)}
							>
								<Image
									src={story.image}
									alt={story.alt}
									fill
									sizes="(min-width: 1280px) 576px, (min-width: 1024px) calc((100vw - 120px) / 2), (min-width: 640px) 576px, calc(100vw - 32px)"
									className="object-contain"
								/>
							</div>
							<div className={cn(index % 2 === 1 && "lg:order-1")}>{story.content}</div>
						</MotionEffect>
					))}
				</div>

				<div className="mt-20 text-center lg:mt-20">
					<h2 className="mx-auto block max-w-6xl bg-linear-to-r from-[rgb(91,26,128)] to-[rgb(233,30,140)] bg-clip-text pb-2 text-center text-2xl leading-tight font-bold tracking-tight text-transparent sm:text-3xl lg:text-5xl">
						Secure the Transaction. Verify the Identity. Preserve the Trust.
					</h2>
					<div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
						<LandingNotarizeButton className="h-12 w-full px-7 text-base sm:w-auto">
							Notarize Now
						</LandingNotarizeButton>
						<Link
							href={"/enp-commission-application" as Route}
							className={cn(buttonVariants({ size: "lg" }), "h-12 w-full px-7 text-base sm:w-auto")}
						>
							Apply as an ENP
						</Link>
					</div>
				</div>
			</div>
		</section>
	)
}
