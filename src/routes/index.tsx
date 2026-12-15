import { createFileRoute } from '@tanstack/react-router';
import { HomePage } from '@/components/indrobe';
export const Route = createFileRoute('/')({
  head: () => ({ meta: [{title:'Indrobe — A new chapter for your closet'}, {name:'description',content:'Give your favourite pieces a second life with Indrobe.'},{property:'og:title',content:'Indrobe — A new chapter for your closet'},{property:'og:description',content:'Give your favourite pieces a second life with Indrobe.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}] }),
  component: HomePage,
});
