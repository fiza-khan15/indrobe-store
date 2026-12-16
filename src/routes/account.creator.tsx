import { createFileRoute } from '@tanstack/react-router';
import { AccountPage } from '@/components/indrobe';
export const Route = createFileRoute('/account/creator')({
 head: () => ({ meta: [{title:'Creator account | Indrobe'},{name:'description',content:'View and edit your saved creator profile on Indrobe.'},{property:'og:title',content:'Creator account | Indrobe'},{property:'og:description',content:'View and edit your saved creator profile on Indrobe.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}] }),
 component: () => <AccountPage kind="creator"/>,
});
