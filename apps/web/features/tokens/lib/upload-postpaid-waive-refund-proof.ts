import {
	readUploadErrorMessage,
	validateQuotePaymentProofFile,
} from "@/features/appointments/lib/upload-quote-payment-proof"
import { env } from "@/env"

/** Uploads ENP proof that they already refunded the client for a postpaid waive request. */
export async function uploadPostpaidWaiveRefundProof(
	ledgerEntryId: string,
	file: File
): Promise<{ fileObjectId: string }> {
	const err = validateQuotePaymentProofFile(file)
	if (err) throw new Error(err)

	const form = new FormData()
	form.append("file", file)
	form.append("ledger_entry_id", ledgerEntryId)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${base}/v1/files/postpaid-waive-refund-proof-upload`, {
		method: "POST",
		body: form,
		credentials: "include",
	})
	if (!res.ok) throw new Error(await readUploadErrorMessage(res))

	const data = (await res.json()) as { fileObjectId?: string }
	if (!data.fileObjectId) throw new Error("Upload succeeded but no file id was returned")
	return { fileObjectId: data.fileObjectId }
}
