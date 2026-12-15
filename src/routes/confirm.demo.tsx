import { createFileRoute } from '@tanstack/react-router';
import { ConfirmationPage } from '@/components/indrobe';
export const Route = createFileRoute('/confirm/demo')({
 head: () => ({ meta: [{title:'Order confirmation preview | Indrobe'},{name:'description',content:'Indrobe UI preview — Order confirmation preview.'},{property:'og:title',content:'Order confirmation preview | Indrobe'},{property:'og:description',content:'Indrobe UI preview — Order confirmation preview.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}] }),
 component: ConfirmationPage,
});
