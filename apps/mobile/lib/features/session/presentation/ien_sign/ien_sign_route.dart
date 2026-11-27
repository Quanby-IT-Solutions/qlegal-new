import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/session/data/docusign_return.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_controller.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_screen.dart';
import 'package:mobile/core/navigation/page_transitions.dart';

/// `/appointments/:id/ien-sign?documentFileId=&role=` (IEN-2): the in-person sign page.
///
/// Wires [IenSignController] to [IenSignScreen]. The path and the two query names match
/// web's, so a signing link pasted into a message parses the same on both.
class IenSignRoute extends StatelessWidget {
  const IenSignRoute({
    super.key,
    required this.appointmentId,
    this.documentFileId = '',
    this.role = 'principal',
  }) : bookOnly = false;

  /// `/appointments/:id/enb-sign` (IEN-4): the same page, opened at the notarial book.
  /// A QR code or a link from the notary lands here and the page starts at the book.
  const IenSignRoute.book({super.key, required this.appointmentId})
    : documentFileId = '',
      role = 'principal',
      bookOnly = true;

  final String appointmentId;
  final String documentFileId;
  final String role;
  final bool bookOnly;

  @override
  Widget build(BuildContext context) => _IenSignView(
    args: IenSignArgs(
      appointmentId: appointmentId,
      documentFileId: documentFileId,
      role: IenSignArgs.roleFrom(role),
      bookOnly: bookOnly,
    ),
  );
}

class _IenSignView extends ConsumerStatefulWidget {
  const _IenSignView({required this.args});

  final IenSignArgs args;

  @override
  ConsumerState<_IenSignView> createState() => _IenSignViewState();
}

class _IenSignViewState extends ConsumerState<_IenSignView>
    with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  /// Coming back to the app re-reads the book at once instead of waiting out the poll.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) return;
    unawaited(
      ref.read(ienSignControllerProvider(widget.args).notifier).refreshBook(),
    );
  }

  Future<void> _openSealed(IenSignController controller) async {
    final String title = context.l10n.delDocumentTitle;
    final ({String path, String? password})? opened = await controller
        .openSealed();
    if (opened == null || !mounted) return;
    await Navigator.of(context).push(
      QPage.imperative<void>(
        builder: (BuildContext context) => NotarizedPdfViewerScreen(
          path: opened.path,
          title: title,
          password: opened.password,
          onBack: () => Navigator.of(context).pop(),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final IenSignArgs args = widget.args;
    final IenSignController controller = ref.read(
      ienSignControllerProvider(args).notifier,
    );
    return IenSignScreen(
      state: ref.watch(ienSignControllerProvider(args)),
      onBack: () =>
          context.canPop() ? context.pop() : context.go(AppRoutes.home),
      onReload: controller.reload,
      onTickStatement: controller.tickStatement,
      onStartLiveness: controller.startLiveness,
      onCheckLocation: controller.checkLocation,
      onContinue: controller.continueToSigning,
      onSigningReturn: controller.onProviderReturn,
      // These two are the provider's callbacks, not a user's tap: nothing is holding a
      // control open for them, so there is nothing to hand the `Future` to.
      onSigningOutcome: (SigningOutcome outcome) =>
          unawaited(controller.signingOutcome(outcome)),
      onSigningClosed: () => unawaited(controller.signingClosed()),
      // **Returned, not `unawaited`** — the rest of these are buttons.
      //
      // `QSingleTap` holds a control while its action's `Future` is pending, and
      // `unawaited` answers void: the guard saw nothing to wait for and let every tap
      // through. The controller methods that *write* carry their own synchronous
      // re-entry guards (`confirmSigned`'s `askSigned`, `signBook`'s `bookBusy`), so the
      // signature itself was never recorded twice — but `checkSigned` has no such guard,
      // and each repeat was another roster read. Handing the `Future` back is all the
      // library needed to guard the control, and it puts the signing screen under the
      // same rule as Home and the request flow.
      onCheckSigned: () => controller.checkSigned(),
      onConfirmSigned: () => controller.confirmSigned(),
      onNotSigned: controller.notSigned,
      onBookRetry: () => controller.refreshBook(),
      onBookSign: (String requestId, signature) =>
          controller.signBook(requestId, signature),
      onBookSheetOpen: controller.openBookSheet,
      onBookSheetClose: controller.closeBookSheet,
      onOpenSealed: () => _openSealed(controller),
      onCopyPassword: controller.copyPassword,
    );
  }
}
