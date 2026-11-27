/// The link shapes web already knew about, now read on mobile too.
///
/// Every case here is taken from `apps/web/features/appointments/lib/
/// extract-doconchain-link.ts`, so a divergence between the two clients shows up as a
/// failure rather than as a signer on a phone who cannot open a page their laptop opens.
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/session/data/doconchain_sign_link.dart';

const String signUrl = 'https://stg-app.doconchain.com/sign/abc123';
const String plotUrl =
    'https://stg-app.doconchain.com/plot/abc?user_type=ENTERPRISE_API&rm=true';

void main() {
  group('extractDoconchainLink reads every shape the endpoints answer in', () {
    test('bare link — what mobile already handled', () {
      expect(
        extractDoconchainLink(<String, Object?>{'link': signUrl}),
        signUrl,
      );
    });

    test('signLink — the sign-link route answers with this name', () {
      expect(
        extractDoconchainLink(<String, Object?>{'signLink': signUrl}),
        signUrl,
      );
    });

    test('inside a data envelope — the WN-212 shape', () {
      expect(
        extractDoconchainLink(<String, Object?>{
          'data': <String, Object?>{'link': signUrl},
        }),
        signUrl,
      );
      expect(
        extractDoconchainLink(<String, Object?>{
          'data': <String, Object?>{'url': signUrl},
        }),
        signUrl,
      );
    });

    test('inside a message object', () {
      expect(
        extractDoconchainLink(<String, Object?>{
          'message': <String, Object?>{'link': signUrl},
        }),
        signUrl,
      );
    });

    test('a value that is not a URL is not a link', () {
      // The field being present is not the test — this is what handing the web view an
      // error string as an address would have looked like.
      expect(
        extractDoconchainLink(<String, Object?>{'link': 'not a url'}),
        isNull,
      );
      expect(extractDoconchainLink(<String, Object?>{'link': ''}), isNull);
      expect(extractDoconchainLink(<String, Object?>{}), isNull);
      expect(extractDoconchainLink('a string'), isNull);
      expect(extractDoconchainLink(null), isNull);
    });
  });

  group(
    'isDoconchainPlotWorkspaceLink separates the plotter from a signer session',
    () {
      test('the ENP workspace is recognised', () {
        expect(isDoconchainPlotWorkspaceLink(plotUrl), isTrue);
      });

      test('a signer link is not', () {
        expect(isDoconchainPlotWorkspaceLink(signUrl), isFalse);
      });

      test('both markers are required, not either', () {
        expect(
          isDoconchainPlotWorkspaceLink(
            'https://x.doconchain.com/p?user_type=ENTERPRISE_API',
          ),
          isFalse,
        );
        expect(
          isDoconchainPlotWorkspaceLink('https://x.doconchain.com/p?rm=true'),
          isFalse,
        );
      });

      test('an unparseable value is not claimed to be the workspace', () {
        expect(isDoconchainPlotWorkspaceLink('::::'), isFalse);
      });
    },
  );

  group(
    'extractMeetingSignLink refuses what must not open in a signer web view',
    () {
      test('the plotting workspace is not a signing link', () {
        expect(
          extractMeetingSignLink(<String, Object?>{'link': plotUrl}),
          isNull,
        );
      });

      test('a payload naming itself something other than sign is ignored', () {
        expect(
          extractMeetingSignLink(<String, Object?>{
            'kind': 'plot',
            'link': signUrl,
          }),
          isNull,
        );
      });

      test('kind: sign passes, as does an absent kind', () {
        expect(
          extractMeetingSignLink(<String, Object?>{
            'kind': 'sign',
            'link': signUrl,
          }),
          signUrl,
        );
        expect(
          extractMeetingSignLink(<String, Object?>{'link': signUrl}),
          signUrl,
        );
      });
    },
  );

  group(
    'a cleartext sign link is upgraded, because the device will not open one',
    () {
      test('the exact link that failed on a handset', () {
        // Reported as "-1 net::ERR_CLEARTEXT_NOT_PERMITTED — link.doconchain.com".
        expect(
          upgradeInsecureSignLink('http://link.doconchain.com/s/AbCd1234'),
          'https://link.doconchain.com/s/AbCd1234',
        );
      });

      test('an https link is returned untouched', () {
        expect(upgradeInsecureSignLink(signUrl), signUrl);
      });

      test('the query survives the upgrade', () {
        // Rewriting these leaves added signers stuck on "SIGNING IN PROGRESS…".
        expect(
          upgradeInsecureSignLink(
            'http://link.doconchain.com/s/x?token=abc&page=1',
          ),
          'https://link.doconchain.com/s/x?token=abc&page=1',
        );
      });

      test('a value that is not a URL is handed back rather than mangled', () {
        expect(upgradeInsecureSignLink('not a url'), 'not a url');
      });
    },
  );

  group('every navigation hop is checked, not just the first', () {
    test('a redirect to cleartext is re-issued over https', () {
      // The hop that kept failing after the link itself was already upgraded.
      expect(
        cleartextUpgradeTarget('http://link.doconchain.com/s/AbCd1234?page=1'),
        'https://link.doconchain.com/s/AbCd1234?page=1',
      );
    });

    test('a secure hop needs no upgrade', () {
      expect(cleartextUpgradeTarget(signUrl), isNull);
      expect(cleartextUpgradeTarget('https://link.doconchain.com/s/x'), isNull);
    });

    test('non-http schemes are left for the WebView to handle', () {
      // A deep link or mailto is not ours to rewrite.
      expect(cleartextUpgradeTarget('mailto:a@b.test'), isNull);
      expect(
        cleartextUpgradeTarget('intent://x#Intent;scheme=https;end'),
        isNull,
      );
      expect(cleartextUpgradeTarget('about:blank'), isNull);
    });

    test('the port and query survive the upgrade', () {
      expect(
        cleartextUpgradeTarget('http://link.doconchain.com:8080/s/x?token=abc'),
        'https://link.doconchain.com:8080/s/x?token=abc',
      );
    });
  });
}
