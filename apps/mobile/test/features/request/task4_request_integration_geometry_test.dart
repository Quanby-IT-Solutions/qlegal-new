import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/capture_session.dart';
import 'package:mobile/features/documents/presentation/screens/capture_pages_screen.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';

import '../../support/harness.dart';

const Size _reference = Size(390, 844);
const Size _compact = Size(375, 667);
const Key _documentFooter = Key('request-document-action-region');
const Key _documentAdd = Key('request-document-add-action');
const Key _actLast = Key('request-act-option-signatureWitnessing');
const Key _modeLast = Key('request-mode-option-hybrid');
const Key _sentAction = Key('request-sent-action');
const Key _capturePrimary = Key('capture-pages-primary-action');
const Key _captureAdd = Key('capture-pages-add-action');

const RequestDraft _documentDraft = RequestDraft();
const RequestDraft _readyDraft = RequestDraft(
  documentId: 'document-1',
  documentTitle: 'Deed of Sale.pdf',
  documentType: 'Deed of Sale',
  act: NotarialAct.acknowledgment,
  mode: SessionMode.remote,
);

Widget _wizard(
  RequestStep step, {
  VoidCallback? onAddDocument,
  void Function(NotarialAct)? onAct,
  void Function(SessionMode)? onMode,
}) => RequestWizardScreen(
  step: step,
  draft: step == RequestStep.document ? _documentDraft : _readyDraft,
  onBack: () {},
  onDraftChanged: (RequestDraft draft) {
    if (draft.act case final NotarialAct act) onAct?.call(act);
    if (draft.mode case final SessionMode mode) onMode?.call(mode);
  },
  onAdvance: () {},
  onAddDocument: onAddDocument,
);

Widget _capture({VoidCallback? onDone, VoidCallback? onAddPage}) =>
    CapturePagesScreen(
      session: CaptureSession(<CapturedPage>[
        const CapturedPage(id: 'first', path: '/tmp/first.jpg'),
        const CapturedPage(id: 'second', path: '/tmp/second.jpg'),
      ]),
      onAddPage: onAddPage ?? () {},
      onRetake: (_) {},
      onRemove: (_) {},
      onMoveUp: (_) {},
      onMoveDown: (_) {},
      onDone: onDone ?? () {},
      onBack: () {},
    );

Widget _withSupportReservation(Widget child) => Builder(
  builder: (BuildContext context) => MediaQuery(
    data: MediaQuery.of(context).copyWith(
      padding: const EdgeInsets.only(bottom: SupportScope.reservedGutter),
    ),
    child: child,
  ),
);

Future<void> _pump(
  WidgetTester tester,
  Widget child, {
  Size size = _reference,
  double scale = 1,
  bool reserveSupport = false,
}) => pumpComponent(
  tester,
  reserveSupport ? _withSupportReservation(child) : child,
  chrome: PumpChrome.page,
  surfaceSize: size,
  textScale: scale,
);

void _expectInside(
  WidgetTester tester,
  Key key,
  Size size, {
  double bottomInset = AppSpacing.xxl,
}) {
  final Rect rect = tester.getRect(find.byKey(key));
  expect(rect.top, greaterThanOrEqualTo(0), reason: '$key top');
  expect(
    rect.bottom,
    lessThanOrEqualTo(size.height - bottomInset),
    reason: '$key bottom',
  );
}

void _expectReachable(WidgetTester tester, Key key, Size size) {
  final Offset center = tester.getCenter(find.byKey(key));
  expect(center.dy, greaterThanOrEqualTo(0), reason: '$key center top');
  expect(
    center.dy,
    lessThanOrEqualTo(size.height - SupportScope.reservedGutter),
    reason: '$key center bottom',
  );
}

Future<void> _bringAboveObstruction(
  WidgetTester tester,
  Key key, {
  required Size size,
  bool expectHitTestable = true,
}) async {
  final Finder target = find.byKey(key);
  await tester.ensureVisible(target);
  await tester.pump();
  for (int attempt = 0; attempt < 4; attempt++) {
    final Rect rect = tester.getRect(target);
    if (rect.bottom <= size.height - SupportScope.reservedGutter) break;
    final Finder actionScroll = find.descendant(
      of: find.byKey(const Key('q-form-action-region')),
      matching: find.byType(Scrollable),
    );
    final Finder contentScroll = find.byKey(const Key('q-form-content-scroll'));
    final Finder scroll = actionScroll.evaluate().isNotEmpty
        ? actionScroll.first
        : contentScroll.evaluate().isNotEmpty
        ? contentScroll
        : find.byType(Scrollable).first;
    await tester.drag(scroll, const Offset(0, -120), warnIfMissed: false);
    await tester.pumpAndSettle();
  }
  _expectReachable(tester, key, size);
  if (expectHitTestable) expect(target.hitTestable(), findsOneWidget);
  expect(tester.takeException(), isNull);
}

void main() {
  testWidgets('390x844 request actions and reasons clear every frame edge', (
    WidgetTester tester,
  ) async {
    int documentAdds = 0;
    await _pump(
      tester,
      _wizard(RequestStep.document, onAddDocument: () => documentAdds++),
    );
    _expectInside(tester, _documentFooter, _reference);
    _expectInside(tester, _documentAdd, _reference, bottomInset: 0);
    await tester.tap(find.byKey(_documentAdd));
    expect(documentAdds, 1);

    int captureAdds = 0;
    await _pump(tester, _capture(onAddPage: () => captureAdds++));
    // Reached, like the act and mode options below: the capture page lists every
    // captured page above the "add another" panel, so with more than a page or two the
    // panel is below the fold by design.
    await tester.ensureVisible(find.byKey(_captureAdd));
    await tester.pumpAndSettle();
    _expectInside(tester, _captureAdd, _reference);
    await tester.tap(find.byKey(_captureAdd));
    expect(captureAdds, 1);

    NotarialAct? chosenAct;
    await _pump(
      tester,
      _wizard(RequestStep.act, onAct: (NotarialAct act) => chosenAct = act),
    );
    await tester.ensureVisible(find.byKey(_actLast));
    await tester.pumpAndSettle();
    _expectInside(tester, _actLast, _reference);
    await tester.tap(find.byKey(_actLast));
    expect(chosenAct, NotarialAct.signatureWitnessing);

    SessionMode? chosenMode;
    await _pump(
      tester,
      _wizard(
        RequestStep.mode,
        onMode: (SessionMode mode) => chosenMode = mode,
      ),
    );
    // The header sits tight under the safe area, as the onboarding steps do — the room
    // above it is the status bar's, not a gap this screen reserves.
    expect(
      tester.getRect(find.byKey(const Key('request-wizard-progress'))).top,
      greaterThanOrEqualTo(0),
    );
    _expectInside(tester, _modeLast, _reference, bottomInset: 0);
    await tester.tap(find.byKey(_modeLast));
    expect(chosenMode, SessionMode.hybrid);

    int sentTaps = 0;
    await _pump(
      tester,
      RequestSentScreen(
        request: const SubmittedRequest(id: 'request-1'),
        onDone: () => sentTaps++,
      ),
    );
    _expectInside(tester, _sentAction, _reference);
    await tester.tap(find.byKey(_sentAction));
    expect(sentTaps, 1);
  });

  for (final double scale in <double>[1, 1.5, 2, 3.1]) {
    testWidgets(
      '375x667 request actions clear reserved help space at ${scale}x',
      (WidgetTester tester) async {
        await _pump(
          tester,
          _wizard(RequestStep.document, onAddDocument: () {}),
          size: _compact,
          scale: scale,
          reserveSupport: true,
        );
        await _bringAboveObstruction(
          tester,
          _documentFooter,
          size: _compact,
          expectHitTestable: false,
        );
        await _bringAboveObstruction(tester, _documentAdd, size: _compact);

        await _pump(
          tester,
          _capture(),
          size: _compact,
          scale: scale,
          reserveSupport: true,
        );
        await _bringAboveObstruction(tester, _capturePrimary, size: _compact);
        await _bringAboveObstruction(tester, _captureAdd, size: _compact);

        await _pump(
          tester,
          _wizard(RequestStep.act),
          size: _compact,
          scale: scale,
          reserveSupport: true,
        );
        await _bringAboveObstruction(tester, _actLast, size: _compact);

        await _pump(
          tester,
          _wizard(RequestStep.mode),
          size: _compact,
          scale: scale,
          reserveSupport: true,
        );
        await _bringAboveObstruction(tester, _modeLast, size: _compact);

        await _pump(
          tester,
          RequestSentScreen(
            request: const SubmittedRequest(id: 'request-1'),
            onDone: () {},
          ),
          size: _compact,
          scale: scale,
          reserveSupport: true,
        );
        await _bringAboveObstruction(tester, _sentAction, size: _compact);
      },
    );
  }
}
