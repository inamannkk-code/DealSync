import { AcceptInviteView } from "@/components/AcceptInviteView";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <AcceptInviteView token={token} />;
}
