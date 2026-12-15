import { createFileRoute } from '@tanstack/react-router';
import { ListingPage } from '@/components/indrobe';
export const Route = createFileRoute('/listings/new')({
 head: () => ({ meta: [{title:'Add a listing | Indrobe'},{name:'description',content:'Indrobe UI preview — Add a listing.'},{property:'og:title',content:'Add a listing | Indrobe'},{property:'og:description',content:'Indrobe UI preview — Add a listing.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}] }),
 component: ListingPage,
});
