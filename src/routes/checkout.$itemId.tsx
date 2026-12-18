import { createFileRoute } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { publicItemQuery } from '@/lib/public-item.query';
import { ItemCheckoutPreview, ItemLoadError, ItemNotFound } from '@/components/public-item';

export const Route = createFileRoute('/checkout/$itemId')({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(publicItemQuery(params.itemId)),
  head: () => ({ meta: [{ title: 'Checkout preview | Indrobe' }, { name: 'description', content: 'Preview checkout for this outfit. Shipping and payment are not connected yet.' }, { property: 'og:title', content: 'Checkout preview | Indrobe' }, { property: 'og:description', content: 'Preview checkout for this outfit. No order or payment is made.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }] }),
  component: CheckoutRoute,
  notFoundComponent: ItemNotFound,
  errorComponent: ItemLoadError,
  pendingComponent: () => <main className="page-container"><p role="status">Loading this piece…</p></main>,
});
function CheckoutRoute() {
  const { itemId } = Route.useParams();
  const { data } = useSuspenseQuery(publicItemQuery(itemId));
  return <ItemCheckoutPreview item={data}/>;
}