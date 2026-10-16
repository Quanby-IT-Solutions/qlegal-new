import { env } from "@/env"
import {
	readUploadErrorMessage,
	validateQuotePaymentProofFile,
} from "@/features/appointments/lib/upload-quote-payment-proof"

/** Uploads the client's proof of a statement payment (receipt or screenshot). */
export async function uploadBillingPaymentProof(
	statementId: string,
	file: File
): Promise<{ fileObjectId: string }> {
	const err = validateQuotePaymentProofFile(file)
	if (err) throw new Error(err)

	const form = new FormData()
	form.append("file", file)
	form.append("statement_id", statementId)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${base}/v1/files/billing-payment-proof-upload`, {
		method: "POST",
		body: form,
		credentials: "include",
	})
	if (!res.ok) throw new Error(await readUploadErrorMessage(res))

	const data = (await res.json()) as { fileObjectId?: string }
	if (!data.fileObjectId) throw new Error("Upload succeeded but no file id was returned")
	return { fileObjectId: data.fileObjectId }
}
