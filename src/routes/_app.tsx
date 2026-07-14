import { createFileRoute } from "@tanstack/react-router";

import { AppShell } from "@/shared/layout/AppShell";
import { AdminRouteGate } from "@/shared/layout/AdminRouteGate";

export const Route = createFileRoute("/_app")({
  component: ProtectedAppShell,
});

function ProtectedAppShell() {
  return (
    <AdminRouteGate>
      <AppShell />
    </AdminRouteGate>
  );
}
