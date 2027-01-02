import { createFileRoute } from '@tanstack/react-router';
import { AdminOrdersPage } from '@/components/admin-orders';
export const Route = createFileRoute('/admin/orders')({
  head: () => ({ meta: [{ title: 'Orders | Indrobe team' }, { name: 'robots', content: 'noindex' }] }),
  component: AdminOrdersPage,
});
