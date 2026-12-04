import { Outlet, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/purchase-returns")({
  component: () => <Outlet />,
});
