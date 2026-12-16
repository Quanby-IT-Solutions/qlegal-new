import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/presentation/enp_stub_page.dart';

/// One record request (spec §4.7).
///
/// Phase p0 stub owned by p4-create: the route, its parameters and the page title are
/// final; the body is replaced by that phase without touching the router.
class EnpRecordRequestDetailScreen extends StatelessWidget {
  const EnpRecordRequestDetailScreen({super.key, required this.requestId});

  /// The record request id from the route.
  final String requestId;

  @override
  Widget build(BuildContext context) => EnpStubPage(
    stubKey: const Key('enp-stub-EnpRecordRequestDetailScreen'),
    title: context.l10n.enpRecordRequestTitle,
    detail: requestId,
  );
}
