import { createFileRoute } from '@tanstack/react-router';
import { ProfilePage } from '@/components/indrobe';
export const Route = createFileRoute('/profile_/buyer')({
 head: () => ({ meta: [{title:'Buyer profile | Indrobe'},{name:'description',content:'Indrobe UI preview — Buyer profile.'},{property:'og:title',content:'Buyer profile | Indrobe'},{property:'og:description',content:'Indrobe UI preview — Buyer profile.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}] }),
 component: () => <ProfilePage kind="buyer"/>,
});
