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
      expect(extractDoconchainLink(<String, Object?>{'link': signUrl}), signUrl);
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

  group('isDoconchainPlotWorkspaceLink separates the plotter from a signer session', () {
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
  });

  group('extractMeetingSignLink refuses what must not open in a signer web view', () {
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
  });
}
