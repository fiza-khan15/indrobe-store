import { createFileRoute } from '@tanstack/react-router';
import { ProfilePage } from '@/components/indrobe';
export const Route = createFileRoute('/profile')({
 head: () => ({ meta: [{title:'Creator profile | Indrobe'},{name:'description',content:'Indrobe UI preview — Creator profile.'},{property:'og:title',content:'Creator profile | Indrobe'},{property:'og:description',content:'Indrobe UI preview — Creator profile.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}] }),
 component: ProfilePage,
});
