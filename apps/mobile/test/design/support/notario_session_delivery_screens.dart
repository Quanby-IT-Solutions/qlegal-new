import 'package:flutter/material.dart';

import 'package:mobile/features/delivery/domain/notarized_document.dart';
import 'package:mobile/features/delivery/presentation/screens/completion_screen.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_document_screen.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/features/session/presentation/screens/review_and_sign_screen.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/features/session/domain/signing_journey.dart';

import 'notario_screen_entry.dart';
import 'notario_session_video_fixtures.dart';
import 'notario_session_visual_fixtures.dart';

final DateTime _now = DateTime.utc(2026, 9, 14, 10);
final SessionReadiness _readiness = SessionReadiness(
  results: const <CheckResult>[
    CheckResult.passed(ReadinessCheck.camera),
    CheckResult.passed(ReadinessCheck.microphone),
    CheckResult.passed(ReadinessCheck.connection),
    CheckResult.passed(ReadinessCheck.battery),
    CheckResult.passed(ReadinessCheck.liveness),
  ],
  hasConfirmedSelfView: true,
  hasConfirmedAudio: true,
);

final List<NotarioScreenEntry> notarioSessionDeliveryScreens =
    <NotarioScreenEntry>[
      _entry(
        'session_lobby',
        '45-session-lobby-final.png',
        (_) => SessionLobbyScreen(
          readiness: _readiness,
          scheduledAt: _now.add(const Duration(hours: 2)),
          onJoin: _noop,
          onReschedule: _noop,
          onRecheck: _noop,
          onConfirmSelfView: _noop,
          onConfirmAudio: _noop,
          onBack: _noop,
        ),
      ),
      _entry(
        'session_live',
        '46-session-live-final.png',
        (_) => _session(
          const NotarialSessionState(),
          video: const NotaryVideoFixture(),
          selfView: const SelfVideoFixture(),
        ),
      ),
      _entry(
        'signing',
        '47-session-review-and-sign-final.png',
        (_) => const _ReviewAndSignFixture(),
      ),
      _entry(
        'session_live',
        '48-session-ended-final.png',
        (_) => _session(const NotarialSessionState().ended()),
      ),
      _entry(
        'deliveryCompleted',
        '49-delivery-completed-final.png',
        (_) => CompletionScreen(
          onViewDocument: _noop,
          onDownload: _noop,
          onShare: _noop,
          onBackToHome: _noop,
        ),
      ),
      _entry(
        'notarizedDocument',
        '50-delivery-notarized-document-final.png',
        (_) => NotarizedDocumentScreen(
          document: const NotarizedDocument(
            id: 'document-1',
            title: 'Deed of Sale.pdf',
            notaryName: 'Atty. Maria Reyes',
            verificationCode: 'NPH-4K8M-2Q7P',
            register: NotarialRegisterEntry(
              documentNumber: '42',
              pageNumber: '18',
              bookNumber: 'I',
              seriesOf: '2026',
            ),
          ),
          onCopyCode: _noop,
          onCheckNow: _noop,
          onDownload: _noop,
          onShare: _noop,
          onBack: _noop,
        ),
      ),
    ];

NotarioScreenEntry _entry(
  String routeName,
  String fileName,
  WidgetBuilder builder,
) => NotarioScreenEntry(
  routeName: routeName,
  fileName: fileName,
  builder: builder,
);

Widget _session(
  NotarialSessionState state, {
  Widget? video,
  Widget? selfView,
}) => NotarialSessionScreen(
  endedOutcome: SessionOutcome.signed,
  state: state,
  notaryName: 'Atty. Maria Reyes',
  onToggle: _ignoreSessionControl,
  onHelp: _noop,
  onLeave: _noop,
  onRejoin: _noop,
  onDone: _noop,
  video: video,
  selfView: selfView,
);

class _ReviewAndSignFixture extends StatefulWidget {
  const _ReviewAndSignFixture();
  @override
  State<_ReviewAndSignFixture> createState() => _ReviewAndSignFixtureState();
}

class _ReviewAndSignFixtureState extends State<_ReviewAndSignFixture> {
  final QSignatureController controller = QSignatureController();

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ReviewAndSignScreen(
    controller: controller,
    documentTitle: 'Affidavit of Loss',
    pageNumber: 1,
    pageCount: 4,
    preview: const DocumentPagePreviewFixture(),
    tapAlternative: const QTapEquivalent(
      label: 'Ask the notary for help',
      onTap: _noop,
    ),
    onSigned: _ignoreSignature,
    onSignLater: _noop,
    onBack: _noop,
  );
}

void _noop() {}
void _ignoreSessionControl(SessionControl _) {}
void _ignoreSignature(QSignature _) {}
