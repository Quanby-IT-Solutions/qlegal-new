import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/presentation/enp_stub_page.dart';

/// The notary's client invite QR (spec §4.13).
///
/// Phase p0 stub owned by p6-tools: the route, its parameters and the page title are
/// final; the body is replaced by that phase without touching the router.
class EnpInviteQrScreen extends StatelessWidget {
  const EnpInviteQrScreen({super.key});

  @override
  Widget build(BuildContext context) => EnpStubPage(
    stubKey: const Key('enp-stub-EnpInviteQrScreen'),
    title: context.l10n.enpInviteQrTitle,
  );
}
