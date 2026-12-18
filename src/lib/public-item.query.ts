import { queryOptions } from '@tanstack/react-query';
import { notFound } from '@tanstack/react-router';
import { getPublicItem } from './listings.functions';

export const publicItemQuery = (id: string) => queryOptions({
  queryKey: ['public-item', id],
  queryFn: async () => {
    const item = await getPublicItem({ data: { id } });
    if (!item) throw notFound();
    return item;
  },
  staleTime: 0,
  gcTime: 10 * 60 * 1000,
  retry: false,
});