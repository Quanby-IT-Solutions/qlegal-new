import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/presentation/enp_stub_page.dart';

/// The notary's own notarized documents (spec §4.9).
///
/// Phase p0 stub owned by p4-create: the route, its parameters and the page title are
/// final; the body is replaced by that phase without touching the router.
class EnpNotarizedListScreen extends StatelessWidget {
  const EnpNotarizedListScreen({super.key});

  @override
  Widget build(BuildContext context) => EnpStubPage(
    stubKey: const Key('enp-stub-EnpNotarizedListScreen'),
    title: context.l10n.enpMoreNotarized,
  );
}
