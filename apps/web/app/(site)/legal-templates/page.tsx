import { brand } from "@/core/brand/brand"
import { LegalTemplatesHub } from "@/features/legal-templates/components/legal-templates-hub"

export const metadata = {
	title: `Legal Document Templates | ${brand.shortName}`,
	description: "Create, fill, and export legal affidavit templates as PDF.",
}

export default function LegalTemplatesPage() {
	return <LegalTemplatesHub />
}
