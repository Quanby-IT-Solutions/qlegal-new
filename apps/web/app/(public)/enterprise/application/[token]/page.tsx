import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { CustomerEnterpriseForm } from "@/features/enterprise-prefilled-forms/components/customer-enterprise-form"

export const metadata: Metadata = {
	title: "Enterprise Application",
	description: `Review and complete your ${brand.shortName} enterprise application.`,
	robots: {
		index: false,
		follow: false,
	},
}

export default async function CustomerEnterpriseApplicationPage({
	params,
}: {
	params: Promise<{ token: string }>
}) {
	const { token } = await params

	return <CustomerEnterpriseForm token={token} />
}
