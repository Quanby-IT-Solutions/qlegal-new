# Audit Target ID Conventions

Audit rows should identify the affected record in `targetId` whenever an action has a single target.

## Single targets

Use the canonical database id for the affected record. The audit interceptor resolves this from:

- explicit `@AuditEvent` metadata
- route params such as `id`, `requestId`, or `{tableName}Id`
- response ids such as `id`, `fileObjectId`, or `paymentIntentId`
- request body/query ids when there is no route or response id

Examples:

- `file_objects` delete: `targetId = <file object id>`
- `payment_intents` create: `targetId = <payment intent id>`
- `enb_access_requests` view: `targetId = <request id>`

## Composite targets

When an action naturally spans a scoped set rather than one row, use labeled colon-separated parts:

`label:value:label:value`

Labels must be stable domain keys, not display text. Values must be raw ids or immutable business keys.

Examples:

- ENB book scope: `enp:<enp user id>:book:<book no>`
- Appointment participant scope: `appointment:<appointment id>:user:<user id>`

Do not use unlabeled composites such as `<userId>:<bookNo>` because reviewers cannot safely interpret them later.

## No target

Use `targetId = null` only for true aggregate/list actions where no single record or stable composite scope exists. The payload should still include enough non-sensitive context to explain the action, such as the endpoint path or filter summary.
