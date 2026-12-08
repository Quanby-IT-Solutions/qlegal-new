"use client"

import { useEffect, useState, type Dispatch, type SetStateAction } from "react"
import type { ContractRouterClient } from "@orpc/contract"

import type { v1Contract } from "@repo/contracts"

import { orpcClient } from "@/services/orpc/client"

import type { UploadedDocument } from "./documents-upload-step"

const client = orpcClient as unknown as ContractRouterClient<
	Pick<typeof v1Contract, "partnerConnect">
>

export function RmsClientAttachment({
	token,
	clientUserId,
	notaryId,
	setDocuments,
}: {
	token: string
	clientUserId: string
	notaryId: string
	setDocuments: Dispatch<SetStateAction<UploadedDocument[]>>
}) {
	const [message, setMessage] = useState("Attaching DMS document…")
	const [failed, setFailed] = useState(false)
	const [attempt, setAttempt] = useState(0)
	useEffect(() => {
		let active = true
		setMessage("Attaching DMS document…")
		setFailed(false)
		void client.partnerConnect
			.prepareRmsUpload({ token, clientUserId, notaryId })
			.then(result => {
				if (!active) return
				const doc = result.document
				if (!doc) {
					setMessage("This document has already been submitted.")
					return
				}
				setDocuments(current =>
					current.some(file => file.fileObjectId === doc.fileObjectId) ? current : [...current, doc]
				)
				setMessage("")
			})
			.catch(() => {
				if (active) {
					setMessage("Unable to attach the DMS document.")
					setFailed(true)
				}
			})
		return () => {
			active = false
		}
	}, [token, clientUserId, notaryId, setDocuments, attempt])
	return message ? (
		<p role="status">
			{message}{" "}
			{failed && (
				<button type="button" className="underline" onClick={() => setAttempt(n => n + 1)}>
					Retry
				</button>
			)}
		</p>
	) : null
}
