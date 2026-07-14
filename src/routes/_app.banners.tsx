import { createFileRoute } from "@tanstack/react-router";

import { BannersAdminPage } from "@/features/ops/banners-admin-page";

export const Route = createFileRoute("/_app/banners")({
  component: BannersAdminPage,
});
