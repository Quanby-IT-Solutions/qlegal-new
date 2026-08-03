# FE-03: Render ENP Template Sources and Custom Forms

## Goal

Update the legal templates hub so built-in templates remain available as fallback, ENP uploaded overrides are visibly marked, and custom ENP forms appear only for their owner.

## Scope

- Load forms from backend.
- Merge backend form state with existing `LEGAL_TEMPLATES`.
- Preserve existing editor behavior for built-in forms.
- Add custom form cards for uploaded-only forms.
- Open private uploaded template files through the access endpoint.

## Files

- Modify `apps/web/features/legal-templates/components/legal-templates-hub.tsx`
- Create `apps/web/features/legal-templates/components/custom-template-card.tsx`

## Rendering Rules

- Built-in card with no ENP upload shows `Default`.
- Built-in card with ENP upload shows `My template`.
- Custom ENP form card shows `Custom`.
- Built-in cards still open current React editors.
- Custom form cards open the uploaded template file or a detail panel with an open/download action.

## Acceptance Criteria

- Built-in legal templates still render when the forms query is loading or unavailable.
- Existing built-in editors still open correctly.
- ENP uploaded built-in forms show `My template`.
- Custom ENP forms are displayed in a separate custom/private section.
- Opening a custom uploaded template uses the private upload access endpoint.

## Verification

```bash
pnpm --filter @repo/web typecheck
```

