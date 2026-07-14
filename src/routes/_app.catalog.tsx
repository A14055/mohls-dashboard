import { createFileRoute } from "@tanstack/react-router";

import { CatalogAdminPage } from "@/features/ops/catalog-admin-page";

export const Route = createFileRoute("/_app/catalog")({
  component: CatalogAdminPage,
});
