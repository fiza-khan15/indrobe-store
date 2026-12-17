import { createFileRoute } from '@tanstack/react-router';
import { ConnectedListingPage } from '@/components/listings';
export const Route = createFileRoute('/listings/new')({
 head: () => ({ meta: [{title:'Add a listing | Indrobe'},{name:'description',content:'Upload photos and save a piece to your creator closet.'},{property:'og:title',content:'Add a listing | Indrobe'},{property:'og:description',content:'Upload photos and save a piece to your creator closet.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}] }),
 component: ConnectedListingPage,
});
