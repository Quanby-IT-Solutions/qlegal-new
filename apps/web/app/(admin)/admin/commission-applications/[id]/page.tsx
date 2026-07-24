import type { Metadata } from "next"

import { AdminCommissionApplicationDetailContent } from "@/features/admin/components/admin-commission-application-detail-content"
import { requireSuperAdmin } from "@/features/admin/lib/require-super-admin"

export const metadata: Metadata = {
	title: "Commission Application",
}

export default async function AdminCommissionApplicationDetailPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { forbidden } = await requireSuperAdmin()
	if (forbidden) return forbidden

	const { id } = await params

	return <AdminCommissionApplicationDetailContent applicationId={id} />
}
