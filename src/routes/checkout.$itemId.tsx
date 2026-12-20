import { createFileRoute } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { publicItemQuery } from '@/lib/public-item.query';
import { ItemLoadError, ItemNotFound } from '@/components/public-item';
import { ConnectedCheckout } from '@/components/checkout';

export const Route = createFileRoute('/checkout/$itemId')({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(publicItemQuery(params.itemId)),
  head: () => ({ meta: [{ title: 'Checkout | Indrobe' }, { name: 'description', content: 'Enter your delivery details and calculate shipping for your Indrobe outfit.' }, { property: 'og:title', content: 'Checkout | Indrobe' }, { property: 'og:description', content: 'Guest checkout with shipping and a 15-minute item hold. Payments are not connected yet.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }] }),
  component: CheckoutRoute,
  notFoundComponent: ItemNotFound,
  errorComponent: ItemLoadError,
  pendingComponent: () => <main className="page-container"><p role="status">Loading this piece…</p></main>,
});
function CheckoutRoute() {
  const { itemId } = Route.useParams();
  const { data } = useSuspenseQuery(publicItemQuery(itemId));
  return <ConnectedCheckout key={itemId} item={data}/>;
}