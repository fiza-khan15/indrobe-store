import { createFileRoute } from '@tanstack/react-router';
import { ProfilePage } from '@/components/indrobe';
export const Route = createFileRoute('/profile')({
 head: () => ({ meta: [{title:'Creator profile | Indrobe'},{name:'description',content:'Save your private creator profile on Indrobe.'},{property:'og:title',content:'Creator profile | Indrobe'},{property:'og:description',content:'Save your private creator profile on Indrobe.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}] }),
 component: ProfilePage,
});
