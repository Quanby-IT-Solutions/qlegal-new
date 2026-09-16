import { redirect } from "next/navigation"

function searchParamsToQuery(
	searchParams: Record<string, string | string[] | undefined>
): string {
	const params = new URLSearchParams()
	for (const [key, value] of Object.entries(searchParams)) {
		if (value == null) continue
		if (Array.isArray(value)) {
			for (const item of value) params.append(key, item)
		} else {
			params.set(key, value)
		}
	}
	const qs = params.toString()
	return qs ? `?${qs}` : ""
}

/** Upload document flow lives under Book Appointment — preserve payment return params. */
export default async function UploadDocumentPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
	const resolved = await searchParams
	redirect(`/book-appointments${searchParamsToQuery(resolved)}`)
}
