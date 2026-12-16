import { createFileRoute } from '@tanstack/react-router';
import { AccountPage } from '@/components/indrobe';
export const Route = createFileRoute('/account/buyer')({
 head: () => ({ meta: [{title:'Buyer account | Indrobe'},{name:'description',content:'View and edit your saved buyer profile on Indrobe.'},{property:'og:title',content:'Buyer account | Indrobe'},{property:'og:description',content:'View and edit your saved buyer profile on Indrobe.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}] }),
 component: () => <AccountPage kind="buyer"/>,
});
