# @repo/signing-ui

React components for viewing a PDF with signature fields and collecting a signature. The host owns users, documents, and storage. This package does not talk to Qsign, Better Auth, or Next.js.

## Host example

```tsx
import { useState } from "react"
import { Toaster } from "sonner"

import {
	PdfViewerWithOverlay,
	SignaturePad,
	type SigningUiAuth,
	type SigningUiDataSource,
	type SigningUiField,
} from "@repo/signing-ui"

const auth: SigningUiAuth = {
	getHeaders: () => ({ Authorization: `Bearer ${sessionToken}` }),
	getUser: () => ({ id: "user-1", name: "Elena Cruz" }),
}

const dataSource: SigningUiDataSource = {
	async loadDocument(documentId) {
		const response = await fetch(`${api}/documents/${documentId}`, {
			headers: await auth.getHeaders(),
		})
		const body = await response.json()
		return { url: body.url }
	},
	async listFields(documentId) {
		const response = await fetch(`${api}/documents/${documentId}/fields`, {
			headers: await auth.getHeaders(),
		})
		return (await response.json()) as SigningUiField[]
	},
	async saveField(documentId, field) {
		await fetch(`${api}/documents/${documentId}/fields/${field.id}`, {
			method: "PUT",
			headers: { ...(await auth.getHeaders()), "Content-Type": "application/json" },
			body: JSON.stringify(field),
		})
	},
	async signField(documentId, fieldId, signature) {
		await fetch(`${api}/documents/${documentId}/fields/${fieldId}/signature`, {
			method: "PUT",
			headers: { ...(await auth.getHeaders()), "Content-Type": "application/json" },
			body: JSON.stringify(signature),
		})
	},
	async submit(documentId) {
		await fetch(`${api}/documents/${documentId}/complete`, {
			method: "POST",
			headers: await auth.getHeaders(),
		})
	},
}

const api = "https://sign.example/api"
const sessionToken = "host-session"

export function SigningPanel({ documentId }: { documentId: string }) {
	const [url, setUrl] = useState<string | null>(null)
	const [fields, setFields] = useState<SigningUiField[]>([])

	return (
		<>
			{/* SignaturePad reports a rejected mark with toast.error. */}
			<Toaster />
			<div className="grid grid-cols-[minmax(0,1fr)_320px]">
				{url ? (
					<PdfViewerWithOverlay
						fileUrl={url}
						workerSrc="/assets/pdf.worker.min.mjs"
						fields={fields.map(field => ({
							id: field.id,
							type: field.type,
							label: field.label,
							position: { x: field.x, y: field.y, pageNumber: field.pageNumber },
							size: { width: field.width, height: field.height },
							signed: field.signed,
							signatureValue: field.signatureValue,
							rotation: field.rotation,
						}))}
					/>
				) : (
					<button
						type="button"
						onClick={() => {
							void dataSource.loadDocument(documentId).then(document => setUrl(document.url))
							void dataSource.listFields(documentId).then(setFields)
						}}
					>
						Open document
					</button>
				)}
				<SignaturePad />
			</div>
		</>
	)
}
```

`workerSrc` defaults to `/pdf.worker.min.mjs`. A host that is not a Next app sets it to wherever that host serves the pdf.js worker, as the example does with `/assets/pdf.worker.min.mjs`. The viewer fills its parent. It does not take over the page, so it can sit beside other content.

Mount `<Toaster />` from `sonner` somewhere in the host tree. `SignaturePad` calls `toast.error` when a mark cannot be read, and that call is silent until a toaster is mounted.

## Field placement

`FieldPlacementEditor` places signature, initials, date and text fields for each signer role. It is the same zoom, pinch and mobile surface the Qsign prepare page uses. Pass a document id, the signer roles and a `SigningUiDataSource`. Field writes go through `saveFields` (a whole-set replace). Saved layouts come back from `listLayouts` and are applied with the shared geometry helper in `@repo/qsign-contracts/field-geometry`, which is also what the API uses. Coordinates are PDF points: page, x, y, width, height, rotation.

```tsx
<FieldPlacementEditor
  documentId={documentId}
  documentUrl={url}
  recipients={roles}
  existingFields={fields}
  dataSource={dataSource}
/>
```

## Signer flow

`SignerFlow` is the ceremony: review the assigned fields, sign them, accept the host's versioned assent, decline with a reason, and complete. Every write goes through `SigningUiDataSource`. The host supplies three slots:

- `assentSlot` renders the host's wording and calls `accept(versionId)`.
- `stepUpSlot` collects an MFA code. This package does not import Better Auth. When `isStepUp(error)` is true, the flow shows the slot and retries the same completion with the code.
- `certificateSlot` is the keystore. Qsign mounts the FEAT-024 certificate step here. `p12Base64` and `passphrase` are passed to `submit` unchanged and are never logged.

While `otherSignersPending` is true, an ENP's fields are read-only and the surface says "Waiting for signers". They become signable when the adapter reports those signers are done (`NOTARY_SIGNS_LAST`).

`onFieldSigned`, `onDeclined` and `onCompleted` are the typed callbacks a host can forward to its own session. Pass `children` to keep a host's existing sign page; omit it to use the embeddable surface beside a video panel.

```tsx
<section aria-label="Video">Session</section>
<SignerFlow
  documentId={documentId}
  dataSource={dataSource}
  signer={{ id, name, role: "enp" }}
  fields={fields}
  otherSignersPending={otherSignersPending}
  assentSlot={({ accept }) => (
    <button type="button" onClick={() => accept("policy-v3")}>
      I agree to policy-v3
    </button>
  )}
  stepUpSlot={async () => askForCode()}
  isStepUp={isStepUp}
  certificateSlot={({ onReady }) => (
    <button type="button" onClick={() => onReady(credential)}>
      Use certificate
    </button>
  )}
  onFieldSigned={event => session.send(event)}
  onDeclined={event => session.send(event)}
  onCompleted={event => session.send(event)}
/>
```

`credential` is whatever the host's keystore produced. Do not log `p12Base64` or `passphrase`.
```
