import { createFileRoute } from '@tanstack/react-router';
import { AdminPage } from '@/components/indrobe';
export const Route = createFileRoute('/admin/orders')({
 head: () => ({ meta: [{title:'Admin orders preview | Indrobe'},{name:'description',content:'Indrobe UI preview — Admin orders preview.'},{property:'og:title',content:'Admin orders preview | Indrobe'},{property:'og:description',content:'Indrobe UI preview — Admin orders preview.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}] }),
 component: AdminPage,
});
