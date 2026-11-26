import { notFound } from "next/navigation";
import Contracts from "../contracts";

export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const contractId = Number(id);
  if (!/^\d+$/.test(id) || contractId < 1 || contractId > 2147483647) notFound();
  return <Contracts key={contractId} initialId={contractId} />;
}
