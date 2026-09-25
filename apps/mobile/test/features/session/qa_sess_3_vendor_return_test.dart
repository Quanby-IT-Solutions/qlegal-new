import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/session/data/docusign_return.dart';

/// `QA-SESS-3` F4 — the signing session ends on the provider's own page, not on a return.
///
/// **Observed live on 2026-09-22**, appointment `f7bf1f3f`, signing project `61542fcd`.
/// The principal signed, and then:
///
/// 1. DocOnChain showed its own confirmation — "Thank you! The document has been signed and
///    completed." — on `sb-app.doconchain.com`, with a **Close** button.
/// 2. Close did not close the sheet. It walked the WebView to DocOnChain's public marketing
///    site, DOC Sign / DOC Verify / DOC Protect and SIGN UP / LOGIN, still inside a sheet
///    titled "Sign this document".
/// 3. The only way back to the notarial session was the app's own X.
///
/// No return URL was produced at any point, so `DocusignReturn.parse` never fired. AC2 asks
/// for proof that the return `event` is parsed and the endings distinguished; in production
/// that code has never run. The signature was still recorded, because the app learns it from
/// the next roster read — but that is the fallback carrying the flow, not the contract.
///
/// **Whether the return URL is configured at all on this deployment is a question for the
/// tech lead.** This recogniser is the safety net underneath that answer, and it decides
/// nothing about the outcome: it closes the sheet, and the server is asked what landed.
void main() {
  group('the provider\'s own completion pages are recognised', () {
    test('the page reached the moment signing completes', () {
      expect(
        isVendorSigningEnd(
          'https://sb-app.doconchain.com/quanby-document-sent',
        ),
        isTrue,
      );
      expect(
        isVendorSigningEnd('https://sb-app.doconchain.com/congratulations'),
        isTrue,
      );
    });

    test('with a trailing slash or a query, as a real redirect arrives', () {
      expect(
        isVendorSigningEnd('https://sb-app.doconchain.com/congratulations/'),
        isTrue,
      );
      expect(
        isVendorSigningEnd(
          'https://sb-app.doconchain.com/quanby-document-sent?id=abc',
        ),
        isTrue,
      );
    });

    test('in production as well as the sandbox, because the host is not matched', () {
      // The vendor's host differs between its sandbox and production, and this app is
      // never told which it is pointed at. Matching the host would work in one and
      // silently never match in the other — the same trap `_returnPath` avoids.
      expect(
        isVendorSigningEnd('https://app.doconchain.com/congratulations'),
        isTrue,
      );
    });
  });

  group('and nothing else is', () {
    test('not the signing page itself', () {
      // The single most expensive false positive available: closing the sheet in the
      // middle of the act, before the signature is applied.
      expect(
        isVendorSigningEnd('https://sb-app.doconchain.com/sign/abc123'),
        isFalse,
      );
      expect(isVendorSigningEnd('https://sb-app.doconchain.com/'), isFalse);
    });

    test('not a path that merely contains one', () {
      // Matched exactly rather than by prefix or substring, so the flow's own pages
      // cannot collide with its ending.
      expect(
        isVendorSigningEnd(
          'https://sb-app.doconchain.com/congratulations/step/2',
        ),
        isFalse,
      );
      expect(
        isVendorSigningEnd('https://sb-app.doconchain.com/pre-congratulations'),
        isFalse,
      );
    });

    test('not rubbish', () {
      expect(isVendorSigningEnd('not a url at all'), isFalse);
      expect(isVendorSigningEnd(''), isFalse);
    });
  });

  group('it does not pretend to know the outcome', () {
    test('a completion page is not a parsed return', () {
      // The two recognisers stay apart on purpose. `parse` answers "what happened";
      // this one answers only "is this over". Arriving somewhere is not evidence of a
      // signature, which is the rule the whole file exists to state.
      expect(
        DocusignReturn.parse(
          'https://sb-app.doconchain.com/quanby-document-sent',
        ),
        isNull,
        reason:
            'if this parsed as a return it would inherit the no-event-means-signed '
            'allowance, and claim a signature from a page having been visited',
      );
    });

    test('a real return URL still parses, and still distinguishes endings', () {
      // The repair must not cost the behaviour AC2 is actually written about, for the
      // deployment where the return URL does work.
      expect(
        DocusignReturn.parse(
          'https://app.example/quicksign/docusign-return?event=signing_complete',
        )?.outcome,
        SigningOutcome.signed,
      );
      expect(
        DocusignReturn.parse(
          'https://app.example/quicksign/docusign-return?event=decline',
        )?.outcome,
        SigningOutcome.declined,
      );
      expect(
        DocusignReturn.parse(
          'https://app.example/quicksign/docusign-return?event=session_timeout',
        )?.outcome,
        SigningOutcome.abandoned,
      );
    });
  });
}
