# DocuSign Standard Fields touch contract

These DOM fixtures check the narrow sidebar-to-page event adapter against
the inspected sender editor's click-to-add contract. They do not access a live
envelope and do not verify DocuSign persistence end to end.

Run with `jsdom` available on the Node module path:

```sh
node --test apps/mobile/test/webview/docusign_standard_fields_touch_test.cjs
```

The fixtures run locally and do not make network requests.

## Native verification

Verified in the Flutter WKWebView on the iPhone 16e simulator running iOS 26.2:

1. Select a recipient, then **Signature** in DocuSign's **Standard Fields** sidebar.
2. Tap the PDF. Confirm DocuSign opens the field's Signature properties.
3. Choose another recipient and place their signature field.
4. Switch between recipients. Confirm both fields remain with their original assignments.
5. Tap **Fit**. Confirm both fields remain.
6. Undo the diagnostic fields without sending the envelope.

Before the adapter, the same sidebar-and-page taps produced a floating preview
that disappeared when changing recipients. With the adapter, the cyan and green
recipient fields remained through recipient changes and Fit. Both diagnostic
fields were undone; no envelope was sent.

The iPhone 13 running iOS 18 has not been tested. This check verifies placement
inside the live editor, not server persistence after sending or reopening it.
