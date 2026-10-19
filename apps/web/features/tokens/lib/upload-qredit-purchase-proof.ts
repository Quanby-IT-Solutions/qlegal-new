import { env } from "@/env"
import {
	readUploadErrorMessage,
	validateQuotePaymentProofFile,
} from "@/features/appointments/lib/upload-quote-payment-proof"

/** Uploads the ENP's proof of a bank transfer to Quanby for a Qredit purchase. */
export async function uploadQreditPurchaseProof(
	paymentIntentId: string,
	file: File
): Promise<{ fileObjectId: string }> {
	const err = validateQuotePaymentProofFile(file)
	if (err) throw new Error(err)

	const form = new FormData()
	form.append("file", file)
	form.append("payment_intent_id", paymentIntentId)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${base}/v1/files/qredit-purchase-proof-upload`, {
		method: "POST",
		body: form,
		credentials: "include",
	})
	if (!res.ok) throw new Error(await readUploadErrorMessage(res))

	const data = (await res.json()) as { fileObjectId?: string }
	if (!data.fileObjectId) throw new Error("Upload succeeded but no file id was returned")
	return { fileObjectId: data.fileObjectId }
}
