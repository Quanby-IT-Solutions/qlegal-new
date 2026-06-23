import { redirect } from "next/navigation"

/** Upload document flow lives under Book Notarization. */
export default function UploadDocumentPage() {
	redirect("/find-notary")
}
