import { createFileRoute } from '@tanstack/react-router';
import { CheckoutPage } from '@/components/indrobe';
export const Route = createFileRoute('/checkout/demo')({
 head: () => ({ meta: [{title:'Checkout preview | Indrobe'},{name:'description',content:'Indrobe UI preview — Checkout preview.'},{property:'og:title',content:'Checkout preview | Indrobe'},{property:'og:description',content:'Indrobe UI preview — Checkout preview.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}] }),
 component: CheckoutPage,
});
