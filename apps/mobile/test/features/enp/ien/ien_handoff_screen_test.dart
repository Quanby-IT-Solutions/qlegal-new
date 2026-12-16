import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_ien_links.dart';
import 'package:mobile/features/enp/presentation/enp_ien_link_handoff.dart';

const _url =
    'https://app.example.test/appointments/apt-1/ien-sign?documentFileId=f1';

List<IenSignerLink> _links({bool firstSigned = false}) => [
  IenSignerLink(
    key: 'a',
    name: 'Client A. Sample',
    role: IenLinkRole.principal,
    url: _url,
    signed: firstSigned,
  ),
  const IenSignerLink(
    key: 'b',
    name: 'Client C. Sample',
    role: IenLinkRole.principal,
    url: _url,
  ),
  const IenSignerLink(
    key: 'w',
    name: 'Witness B. Sample',
    role: IenLinkRole.witness,
    url: 'https://app.example.test/w',
    locked: true,
  ),
];

Future<List<String>> _pump(WidgetTester tester, Widget screen) async {
  final shared = <String>[];
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        ienLinkSharerProvider.overrideWithValue((url) async {
          shared.add(url);
        }),
      ],
      child: MaterialApp(
        theme: AppTheme.light(),
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        home: screen,
      ),
    ),
  );
  await tester.pumpAndSettle();
  return shared;
}

Finder _button(String label) => find.ancestor(
  of: find.text(label),
  matching: find.bySubtype<ButtonStyleButton>(),
);

void main() {
  testWidgets('full screen: title, signer card, QR, scan hint, backup link', (
    tester,
  ) async {
    await _pump(tester, IenLinkHandoffScreen(links: _links()));
    expect(find.text('Hand over the sign link'), findsOneWidget);
    expect(find.text('Signer 1 of 3'), findsOneWidget);
    expect(find.text('Waiting to sign'), findsOneWidget);
    expect(find.text('CS'), findsOneWidget);
    expect(
      tester.widget<IenQrCode>(find.byKey(const ValueKey('ienQr'))).data,
      _url,
    );
    expect(
      find.text('Ask the client to scan this in the NotarioPH app.'),
      findsOneWidget,
    );
    expect(find.text('Backup link'), findsOneWidget);
    expect(find.byType(SelectableText), findsOneWidget);
    expect(
      tester.widget<SelectableText>(find.byType(SelectableText)).data,
      _url,
    );
  });

  testWidgets('the roster shows who has signed and who is locked', (
    tester,
  ) async {
    await _pump(tester, IenLinkHandoffScreen(links: _links(firstSigned: true)));
    // The first signer has signed: no QR, a success callout, a Signed pill in the roster.
    expect(find.byKey(const ValueKey('ienQr')), findsNothing);
    expect(find.text('Client A. Sample has signed.'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Who has signed'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Who has signed'), findsOneWidget);
    expect(find.text('Signed'), findsWidgets);
    expect(find.text('Unlocks after every client has signed.'), findsWidgets);
  });

  testWidgets('Next moves to the second client, Previous returns', (
    tester,
  ) async {
    await _pump(tester, IenLinkHandoffScreen(links: _links()));
    await tester.tap(_button('Next signer'));
    await tester.pumpAndSettle();
    expect(find.text('Signer 2 of 3'), findsOneWidget);
    await tester.tap(_button('Previous signer'));
    await tester.pumpAndSettle();
    expect(find.text('Signer 1 of 3'), findsOneWidget);
  });

  testWidgets('Copy puts the exact link on the clipboard; Share hands it on', (
    tester,
  ) async {
    String? copied;
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
      SystemChannels.platform,
      (call) async {
        if (call.method == 'Clipboard.setData') {
          copied = (call.arguments as Map)['text'] as String?;
        }
        return null;
      },
    );
    addTearDown(
      () => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        SystemChannels.platform,
        null,
      ),
    );
    final shared = await _pump(tester, IenLinkHandoffScreen(links: _links()));
    await tester.scrollUntilVisible(
      _button('Copy link'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(_button('Copy link'));
    await tester.pumpAndSettle();
    expect(copied, _url);
    expect(find.text('Link copied.'), findsOneWidget);
    await tester.tap(_button('Share link'));
    await tester.pump();
    expect(shared, [_url]);
  });

  testWidgets('the roster follows the server while the screen is open', (
    tester,
  ) async {
    var signed = false;
    await _pump(
      tester,
      IenLinkHandoffScreen(
        links: _links(),
        loadLinks: () async => _links(firstSigned: signed),
      ),
    );
    expect(find.byKey(const ValueKey('ienQr')), findsOneWidget);
    signed = true;
    // The poll interval of the sign controller drives the timer.
    await tester.pump(const Duration(seconds: 30));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('ienQr')), findsNothing);
  });

  testWidgets('no signers: the empty line, not a blank screen', (tester) async {
    await _pump(tester, const IenLinkHandoffScreen(links: []));
    expect(find.text('No signers to show yet.'), findsOneWidget);
  });
}
