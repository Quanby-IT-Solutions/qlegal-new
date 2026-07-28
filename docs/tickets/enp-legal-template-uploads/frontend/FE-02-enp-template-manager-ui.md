# FE-02: Build ENP Template Manager UI

## Goal

Add an ENP-only management interface on the legal templates page for uploading private templates and creating custom legal forms.

## Scope

- Add manager component.
- Gate visibility to ENP users.
- Support upload for existing built-in forms.
- Support adding a new custom legal form with name, optional description, and uploaded template.

## Files

- Create `apps/web/features/legal-templates/components/enp-template-manager.tsx`
- Modify `apps/web/features/legal-templates/components/legal-templates-hub.tsx`

## UI Requirements

- Show a management section only for ENPs.
- Existing form upload:
  - Select a built-in form.
  - Choose PDF/DOCX file.
  - Upload file.
  - Register upload against selected built-in form.
- Custom form creation:
  - Enter legal form name.
  - Enter optional description.
  - Choose PDF/DOCX template file.
  - Upload file.
  - Create custom legal form.
- Use `toast` for success/failure feedback.
- Use existing shadcn/Tailwind controls and project icon conventions.

## Acceptance Criteria

- Non-ENP users do not see the manager.
- ENP can upload a template for a built-in form.
- ENP can create a custom legal form.
- Pending states disable submit buttons.
- File input accepts only PDF/DOCX extensions and MIME types.

## Verification

```bash
pnpm --filter @repo/web typecheck
```

