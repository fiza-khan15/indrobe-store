import { useState } from 'react';
import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { useQueryErrorResetBoundary } from '@tanstack/react-query';
import { canBuyItem, type PublicItem } from '@/lib/listings';
import { Field, PageTitle } from './indrobe';

export function PublicItemPage({ item }: { item: PublicItem }) {
  const [photo, setPhoto] = useState(0);
  const activePhoto = item.photoUrls[photo] ?? item.photoUrls[0];
  const available = canBuyItem(item);
  return <main className="page-container public-item"><p className="eyebrow">ONE PIECE. A NEW CHAPTER.</p><div className="item-layout">
    <div className="public-media"><div className="public-main-photo"><img src={activePhoto} alt={`${item.title}, photo ${photo + 1}`} width={600} height={800} fetchPriority="high"/></div>
      <div className="public-thumbnails" aria-label="Outfit photos">{item.photoUrls.map((url, index) => <button type="button" key={url} aria-label={`View photo ${index + 1}`} aria-pressed={photo === index} onClick={() => setPhoto(index)}><img src={url} alt="" width={90} height={120} loading="lazy"/></button>)}</div>
      {item.videoUrl && <video controls preload="none" playsInline src={item.videoUrl} poster={item.photoUrls[0]} aria-label={`${item.title} video`} className="listing-video"/>}
    </div>
    <div className="item-details"><span className="status-tag">{available ? 'Available' : 'Sold'}</span><h1>{item.title}</h1>{item.creatorHandle && <p className="item-creator">Worn by <a className="text-link" href={`https://instagram.com/${encodeURIComponent(item.creatorHandle)}`} target="_blank" rel="noreferrer">@{item.creatorHandle}</a></p>}<p className="item-price">₹{item.price.toLocaleString('en-IN')} <small>+ shipping</small></p><div className="item-specs"><div><span>Size</span><strong>{item.size}</strong></div><div><span>Condition</span><strong>{item.condition}</strong></div></div><p className="item-description">{item.description}</p>{item.note && <div className="creator-note"><span className="eyebrow">A NOTE FROM THE CREATOR</span><p>{item.note}</p></div>}
      {available ? <Link to="/checkout/$itemId" params={{ itemId: item.id }} className="button full public-buy">Buy Now <ArrowRight size={18}/></Link> : <button className="button full public-buy" disabled>Sold</button>}
      <p className="item-fineprint">{available ? 'Shipping is calculated at checkout. Payment is not connected yet.' : 'This piece has already found its new owner.'}</p>
    </div>
  </div></main>;
}

export function ItemCheckoutPreview({ item }: { item: PublicItem }) {
  return <main className="page-container"><Link className="back-link" to="/item/$itemId" params={{ itemId: item.id }}>← Back to the item</Link><PageTitle label="CHECKOUT PREVIEW" title="Make it yours." subtitle="Shipping and payment will be connected in the next steps. No order is created here."/><div className="checkout-layout"><section className="panel"><h2>Your delivery details</h2><div className="form-grid"><Field label="Full name" placeholder="Your full name"/><Field label="Email" type="email" placeholder="you@example.com"/><Field label="Mobile number" type="tel" placeholder="10-digit mobile number" wide/><Field label="Full delivery address" placeholder="House / flat, street, area" wide/><Field label="City" placeholder="City"/><Field label="State" placeholder="State"/><Field label="Delivery pincode" placeholder="6-digit pincode" wide/></div><button className="button full checkout-button" disabled>{canBuyItem(item) ? 'Payment not connected yet' : 'Sold'}</button></section><aside className="panel"><h2>Your piece</h2><div className="summary-item"><img src={item.photoUrls[0]} alt={item.title} width={78} height={100}/><div><strong>{item.title}</strong><p>Size {item.size} · {item.condition}</p><span>{canBuyItem(item) ? 'Available' : 'Sold'}</span></div></div><div className="money-row"><span>Item price</span><strong>₹{item.price.toLocaleString('en-IN')}</strong></div><div className="money-row"><span>Shipping</span><span>Calculated in Step 4</span></div><p className="notice">Preview only. No payment, reservation, or order is made.</p></aside></div></main>;
}

export function ItemNotFound() {
  return <main className="page-container"><PageTitle label="ITEM NOT FOUND" title="This piece isn’t here." subtitle="The item link may be incorrect or the listing may no longer be available."/><Link to="/" className="button">Go home</Link></main>;
}
export function ItemLoadError({ reset }: ErrorComponentProps) {
  const router = useRouter(); const boundary = useQueryErrorResetBoundary();
  return <main className="page-container"><PageTitle label="PLEASE TRY AGAIN" title="This piece couldn’t load." subtitle="Please try again to load the outfit and its photos."/><button className="button" onClick={async () => { boundary.reset(); await router.invalidate(); reset(); }}>Try again</button></main>;
}