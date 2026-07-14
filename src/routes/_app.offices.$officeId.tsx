import { createFileRoute } from "@tanstack/react-router";

import { OfficeDetailPage } from "@/features/offices/office-detail-page";

export const Route = createFileRoute("/_app/offices/$officeId")({
  component: OfficeDetailRoute,
});

function OfficeDetailRoute() {
  const { officeId } = Route.useParams();
  return <OfficeDetailPage officeId={officeId} />;
}
