import type { Metadata } from "next"

import { VerifyEnpProfileContent } from "@/features/enp-commission-verification/components/verify-enp-profile-content"

export const metadata: Metadata = {
	title: "Verify Electronic Notary Public",
	description: "Public verification of an Electronic Notary Public photo and notarial credentials.",
	robots: { index: false, follow: false },
}

export default async function VerifyEnpProfilePage({
	params,
}: {
	params: Promise<{ userId: string }>
}) {
	const { userId } = await params

	return (
		<div className="py-4 sm:py-6 lg:py-8">
			<VerifyEnpProfileContent userId={userId} />
		</div>
	)
}
