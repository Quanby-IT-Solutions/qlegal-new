"use client"

import Image from "next/image"

const partners = [
	{
		name: "Gorriceta Africa Cauton & Saavedra",
		url: "https://gorricetalaw.com/",
		logo: "/partners/gorriceta-logo-clean.png",
	},
	{
		name: "NotarioPH",
		url: "https://notario.ph/",
		logo: "/partners/notarioph-logo-clean.png",
	},
	{
		name: "JuanPay",
		url: "https://juanpay.com.ph/",
		logo: "/partners/juanpay-logo-clean.png",
	},
	{
		name: "AltPayNet",
		url: "https://altpaynet.com/",
		logo: "/partners/altpaynet-logo-clean.png",
	},
	{
		name: "DocOnChain",
		url: "https://doconchain.com/home",
		logo: "/partners/doconchain-logo-clean.png",
	},
	{
		name: "HyperVerge",
		url: "https://hyperverge.co/us/",
		logo: "/partners/hyperverge-logo-clean.png",
	},
]

function PartnerCard({ partner }: { partner: (typeof partners)[number] }) {
	return (
		<a
			href={partner.url}
			target="_blank"
			rel="noopener noreferrer"
			className="bg-background hover:border-primary/40 focus-visible:ring-ring flex w-[15.5rem] shrink-0 flex-col items-center justify-center gap-3 rounded-xl border px-4 py-5 shadow-sm transition-colors focus-visible:ring-2 focus-visible:outline-none sm:w-[17rem]"
		>
			<span className="relative flex h-24 w-full items-center justify-center overflow-hidden rounded-lg bg-white px-3 py-2">
				<Image
					src={partner.logo}
					alt={`${partner.name} logo`}
					width={220}
					height={96}
					className="max-h-20 w-auto max-w-[92%] object-contain"
				/>
			</span>
			<span className="text-foreground text-center text-sm leading-snug font-medium">
				{partner.name}
			</span>
		</a>
	)
}

export function TrustedBy() {
	return (
		<section className="bg-muted/20 relative overflow-hidden border-y py-12">
			<div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<h2 className="text-muted-foreground text-center text-sm font-semibold tracking-wider uppercase">
					Trusted by legal and technology partners
				</h2>
			</div>

			<div className="mx-auto mt-8 flex max-w-7xl flex-wrap justify-center gap-3 px-4 sm:gap-4 sm:px-6 lg:px-8">
				{partners.map(partner => (
					<PartnerCard key={partner.name} partner={partner} />
				))}
			</div>
		</section>
	)
}
