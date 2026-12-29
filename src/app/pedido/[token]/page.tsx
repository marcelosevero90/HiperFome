import { OrderTrackingClient } from '@/components/OrderTrackingClient';

export const dynamic = 'force-dynamic';

export default async function PedidoPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <OrderTrackingClient token={token} />;
}
