import { createFileRoute } from '@tanstack/react-router';
import { useSuspenseQuery, queryOptions } from '@tanstack/react-query';
import { getOrderConfirmation } from '@/lib/payments.functions';
import { ConfirmationNotFound, OrderConfirmationPage } from '@/components/confirmation';

const confirmationQuery = (orderId: string) => queryOptions({ queryKey: ['order-confirmation', orderId], queryFn: () => getOrderConfirmation({ data: { orderId } }), staleTime: 0, retry: false });

export const Route = createFileRoute('/confirm/$orderId')({
  head: () => ({ meta: [{ title: 'Order confirmation | Indrobe' }, { name: 'description', content: 'Your Indrobe order confirmation.' }, { name: 'robots', content: 'noindex' }] }),
  component: ConfirmationRoute,
  pendingComponent: () => <main className="page-container"><p role="status">Loading your order…</p></main>,
  errorComponent: () => <main className="page-container"><p role="alert">Your order could not be loaded. Please refresh the page.</p></main>,
});
function ConfirmationRoute() {
  const { orderId } = Route.useParams();
  const { data } = useSuspenseQuery(confirmationQuery(orderId));
  return data ? <OrderConfirmationPage order={data}/> : <ConfirmationNotFound/>;
}
