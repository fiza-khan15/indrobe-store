import { createFileRoute } from '@tanstack/react-router';
import { ItemPage } from '@/components/indrobe';
export const Route = createFileRoute('/item/demo')({
 head: () => ({ meta: [{title:'Terracotta linen midi dress | Indrobe'},{name:'description',content:'Indrobe UI preview — Terracotta linen midi dress.'},{property:'og:title',content:'Terracotta linen midi dress | Indrobe'},{property:'og:description',content:'Indrobe UI preview — Terracotta linen midi dress.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}] }),
 component: ItemPage,
});
