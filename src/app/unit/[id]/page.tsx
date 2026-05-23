import UnitDashboard from "./UnitDashboard";

export default async function UnitPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <UnitDashboard unitId={id} />;
}
