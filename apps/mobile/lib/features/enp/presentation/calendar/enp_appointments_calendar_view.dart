import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';

/// The month calendar behind the Appointments list/calendar toggle (spec §3.2). Embedded, so it has no Scaffold of its own.
///
/// Phase p0 stub owned by p4-create: the route, its parameters and the page title are
/// final; the body is replaced by that phase without touching the router.
class EnpAppointmentsCalendarView extends StatelessWidget {
  const EnpAppointmentsCalendarView({super.key});

  @override
  Widget build(BuildContext context) => Center(
    key: const Key('enp-stub-EnpAppointmentsCalendarView'),
    child: Text(context.l10n.enpStubComingSoon),
  );
}
