import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/presentation/enp_stub_page.dart';

/// Legal document templates (spec §4.6).
///
/// Phase p0 stub owned by p5-templates: the route, its parameters and the page title are
/// final; the body is replaced by that phase without touching the router.
class EnpTemplatesScreen extends StatelessWidget {
  const EnpTemplatesScreen({super.key});

  @override
  Widget build(BuildContext context) => EnpStubPage(
    stubKey: const Key('enp-stub-EnpTemplatesScreen'),
    title: context.l10n.enpMoreTemplates,
  );
}
