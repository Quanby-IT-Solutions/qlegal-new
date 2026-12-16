import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/presentation/enp_stub_page.dart';

/// The Documents tab: uploads open for quotes (spec §4.3).
///
/// Phase p0 stub owned by p1-daily: the route, its parameters and the page title are
/// final; the body is replaced by that phase without touching the router.
class EnpAvailableDocumentsScreen extends StatelessWidget {
  const EnpAvailableDocumentsScreen({super.key});

  @override
  Widget build(BuildContext context) => EnpStubPage(
    stubKey: const Key('enp-stub-EnpAvailableDocumentsScreen'),
    title: context.l10n.enpAvailableDocumentsTitle,
  );
}
