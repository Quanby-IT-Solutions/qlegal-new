import { redirect } from "next/navigation"

/** Upload document flow lives under Book Appointment. */
export default function UploadDocumentPage() {
	redirect("/book-appointments")
}
