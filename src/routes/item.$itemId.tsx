import { createFileRoute, redirect } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { publicItemQuery } from '@/lib/public-item.query';
import { ItemLoadError, ItemNotFound, PublicItemPage } from '@/components/public-item';

export const Route = createFileRoute('/item/$itemId')({
  loader: async ({ context, params }) => {
    const item = await context.queryClient.ensureQueryData(publicItemQuery(params.itemId));
    // Old links that use the long id move to the readable link.
    if (item.slug && params.itemId !== item.slug) throw redirect({ to: '/item/$itemId', params: { itemId: item.slug }, replace: true });
    return item;
  },
  head: ({ loaderData }) => {
    const title = loaderData ? `${loaderData.title} | Indrobe` : 'Item | Indrobe';
    const description = loaderData?.description.slice(0, 160) ?? 'View a pre-loved outfit on Indrobe.';
    const image = loaderData?.photoUrls[0];
    return { meta: [{ title }, { name: 'description', content: description }, { property: 'og:title', content: title }, { property: 'og:description', content: description }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }, ...(image?.startsWith('https://') ? [{ property: 'og:image', content: image }, { name: 'twitter:image', content: image }] : []), ...(!loaderData ? [{ name: 'robots', content: 'noindex' }] : [])] };
  },
  component: ItemRoute,
  pendingComponent: () => <main className="page-container"><p role="status">Loading this piece…</p></main>,
  notFoundComponent: ItemNotFound,
  errorComponent: ItemLoadError,
});
function ItemRoute() {
  const { itemId } = Route.useParams();
  const { data } = useSuspenseQuery(publicItemQuery(itemId));
  return <PublicItemPage key={itemId} item={data}/>;
}