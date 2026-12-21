import { PrintQuoteView } from "@/components/PrintQuoteView";

export default async function QuotePrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PrintQuoteView id={id} />;
}
