# BE-02 Contracts and API Endpoints

**Status:** Planned

**Goal:** Add contract-first API schemas and endpoints for mandatory signing screen-share status and acknowledgment.

## Scope

Add appointment contract schemas and oRPC routes for:

- reading current signer screen-share gate status
- acknowledging that screen sharing is active before signing

## Files

- Modify: `packages/contracts/src/modules/v1/appointments/appointments.schema.ts`
- Modify: `packages/contracts/src/modules/v1/appointments/appointments.contract.ts`

## Contract Schemas

Add:

```ts
export const SigningScreenShareTargetKindSchema = z.enum(["document", "enb_entry"])
export const SigningScreenShareSignerRoleSchema = z.enum(["notary", "principal", "witness", "enp"])

export const GetSigningScreenShareStatusSchema = AppointmentIdSchema.extend({
	targetKind: SigningScreenShareTargetKindSchema,
	targetId: z.string().min(1),
	signerRole: SigningScreenShareSignerRoleSchema,
})

export const AcknowledgeSigningScreenShareSchema = GetSigningScreenShareStatusSchema.extend({
	screenShareActive: z.literal(true),
})

export const SigningScreenShareStatusSchema = z.object({
	required: z.boolean(),
	acknowledged: z.boolean(),
	acknowledgedAt: z.string().nullable(),
	targetKind: SigningScreenShareTargetKindSchema,
	targetId: z.string(),
	signerRole: SigningScreenShareSignerRoleSchema,
})

export type SigningScreenShareStatus = z.infer<typeof SigningScreenShareStatusSchema>
```

## Contract Routes

Add to `appointments.contract.ts`:

```ts
getSigningScreenShareStatus: oc
	.route({
		method: "GET",
		path: "/appointments/{id}/signing-screen-share",
		summary: "Get mandatory screen-share status for a signing turn",
		tags: ["Appointments"],
	})
	.input(GetSigningScreenShareStatusSchema)
	.output(SigningScreenShareStatusSchema),

acknowledgeSigningScreenShare: oc
	.route({
		method: "POST",
		path: "/appointments/{id}/signing-screen-share",
		summary: "Acknowledge mandatory screen sharing before signing",
		tags: ["Appointments"],
	})
	.input(AcknowledgeSigningScreenShareSchema)
	.output(SigningScreenShareStatusSchema),
```

## Acceptance Criteria

- Contract schemas compile and are exported consistently with existing appointment types.
- Routes are under the existing appointment contract.
- Route paths do not include `/v1`; the version router owns that prefix.

## Verification

```bash
pnpm --filter @repo/contracts typecheck
```
