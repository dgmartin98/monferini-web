import RentAdjustments from "./rent-adjustments";

export default async function AdjustmentsPage({ searchParams }: {
  searchParams: Promise<{ contrato?: string | string[] }>;
}) {
  const { contrato } = await searchParams;
  const initialContract = typeof contrato === "string" ? contrato : "";
  return <RentAdjustments key={initialContract} initialContract={initialContract} />;
}
