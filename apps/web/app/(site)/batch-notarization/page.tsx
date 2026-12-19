import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { brand } from "@/core/brand/brand"
import { BatchUploadWorkspace } from "@/features/batch-notarization/components/batch-upload-workspace"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Batch Notarization",
	description: `Upload up to 100 PDFs in one enterprise batch and notarize them cleanly on ${brand.name}.`,
}

export default async function BatchNotarizationPage() {
	const bootstrap = await loadSessionBootstrap()
	if (!bootstrap?.user) {
		redirect("/login?next=/batch-notarization")
	}
	return <BatchUploadWorkspace />
}
