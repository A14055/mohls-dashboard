import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/offices")({
  component: OfficesLayout,
});

function OfficesLayout() {
  return <Outlet />;
}
