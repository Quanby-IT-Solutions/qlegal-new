import type { Metadata } from "next"

import { ContentContainer, PageHeader } from "@/core/components/page-header"

export const metadata: Metadata = {
	title: "Verify Certificate",
}

export default async function VerifyCertificatePage({
	params,
}: {
	params: Promise<{ certificateId: string }>
}) {
	const { certificateId } = await params

	return (
		<ContentContainer className="py-10">
			<PageHeader
				title="Verify Certificate"
				description="Confirm the authenticity of a notarized document."
			/>
			<div className="text-muted-foreground mt-8 rounded-lg border border-dashed p-12 text-center text-sm">
				Certificate verification for <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">{certificateId}</code> coming soon.
			</div>
		</ContentContainer>
	)
}
