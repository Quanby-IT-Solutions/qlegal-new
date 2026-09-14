import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/navigation/app_shell.dart';

Widget notarioShell({required String location, required Widget child}) =>
    ProviderScope(
      child: QAppShell(location: location, child: child),
    );
