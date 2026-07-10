import type { Metadata } from "next"

import { getSession } from "@/services/better-auth/auth-server"
import { Compliance } from "@/features/home/compliance"
import { CTA } from "@/features/home/cta"
import { FAQ } from "@/features/home/faq"
import { Features } from "@/features/home/features"
import { Footer } from "@/features/home/footer"
import { Hero } from "@/features/home/hero"
import { Navbar } from "@/features/home/navbar"
import { TrustedBy } from "@/features/home/trusted-by"

export const metadata: Metadata = {
	title: "Electronic Notarization Platform",
	description:
		"Quanby Legal provides secure electronic notarization, document review, signing, and notarial registry workflows.",
}

export default async function Page() {
	const session = await getSession()
	const user = session?.user ?? null

	return (
		<div className="relative">
			<Navbar user={user ? { name: user.name, email: user.email, image: user.image } : null} />
			<Hero
				isLoggedIn={Boolean(user)}
				user={user ? { name: user.name, email: user.email, image: user.image } : null}
			/>
			<TrustedBy />
			<Features />
			<Compliance />
			<CTA />
			<FAQ />
			<Footer />
		</div>
	)
}
