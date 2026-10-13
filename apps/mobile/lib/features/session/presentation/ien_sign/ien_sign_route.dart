import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/session/data/docusign_return.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_controller.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_screen.dart';

/// `/appointments/:id/ien-sign?documentFileId=&role=` (IEN-2): the in-person sign page.
///
/// Wires [IenSignController] to [IenSignScreen]. The path and the two query names match
/// web's, so a signing link pasted into a message parses the same on both.
class IenSignRoute extends ConsumerWidget {
  const IenSignRoute({
    super.key,
    required this.appointmentId,
    this.documentFileId = '',
    this.role = 'principal',
  });

  final String appointmentId;
  final String documentFileId;
  final String role;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final IenSignArgs args = IenSignArgs(
      appointmentId: appointmentId,
      documentFileId: documentFileId,
      role: IenSignArgs.roleFrom(role),
    );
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
      onSigningOutcome: (SigningOutcome outcome) =>
          unawaited(controller.signingOutcome(outcome)),
      onSigningClosed: () => unawaited(controller.signingClosed()),
      onCheckSigned: () => unawaited(controller.checkSigned()),
    );
  }
}
