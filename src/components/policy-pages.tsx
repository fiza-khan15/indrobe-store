import type { ReactNode } from 'react';
import { PageTitle } from './indrobe';

export const SUPPORT_EMAIL = 'hello@indrobe.store';
const UPDATED = '1 January 2027';

function Policy({ label, title, subtitle, children }: { label: string; title: string; subtitle: string; children: ReactNode }) {
  return <main className="page-container policy-page"><PageTitle label={label} title={title} subtitle={subtitle}/><div className="panel policy-body">{children}<p className="policy-updated">Last updated {UPDATED}. Questions? Write to <a className="text-link" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p></div></main>;
}

export function ReturnsPage() {
  return <Policy label="RETURNS AND REFUNDS" title="Returns and refunds" subtitle="Every piece on Indrobe is pre-loved, so here is how we keep things fair for buyers and creators.">
    <h2>Before you buy</h2>
    <p>Each piece is one of a kind and shown in the creator’s own photos. Please look at every photo, the size, the condition and the description before you pay. Pieces are sold as described, so we do not take returns for change of mind, size or fit.</p>
    <h2>When you can ask for a return or refund</h2>
    <p>Write to us within 48 hours of delivery if the piece:</p>
    <ul><li>is not the piece you ordered,</li><li>arrived damaged, or</li><li>is clearly different from the photos or description (for example, a stain or damage that was not shown).</li></ul>
    <h2>What to send us</h2>
    <p>Email <a className="text-link" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with your order number (it starts with IND-), a short description, and clear photos. If you can, include a video of opening the parcel. We may ask for more photos.</p>
    <h2>What happens next</h2>
    <ul><li>We review your request and reply within 3 working days.</li><li>If it is approved, we arrange the pickup of the piece, and you do not pay for that.</li><li>Once we have received the piece and checked it, we refund the amount you paid for it to your original payment method. Refunds usually reach your account in 5 to 7 working days.</li><li>The piece must come back unwashed, unaltered and with any tags it had.</li></ul>
    <h2>Shipping charges</h2>
    <p>If the return is approved because the piece was wrong, damaged or not as described, we refund the shipping you paid too. Shipping is not refunded for any other reason.</p>
    <h2>If you cancel before it ships</h2>
    <p>Write to us as soon as you can. If the piece has not been handed to the courier, we will cancel the order and refund you in full.</p>
    <h2>If a parcel is lost</h2>
    <p>If the courier loses your parcel, we refund you in full.</p>
  </Policy>;
}

export function PrivacyPage() {
  return <Policy label="YOUR PRIVACY" title="Privacy policy" subtitle="What we collect, why we collect it, and who sees it.">
    <h2>What we collect</h2>
    <ul><li><strong>Buyers:</strong> your name, email, mobile number and delivery address, so we can deliver your order.</li><li><strong>Creators:</strong> your name, email, mobile number, pickup address, Instagram handle, photos and videos of your pieces, and the payout details (UPI or bank account) we use to pay you.</li><li><strong>Everyone:</strong> your sign-in details, and basic technical information such as your device and pages visited, to keep the site working and safe.</li></ul>
    <h2>How we use it</h2>
    <p>We use your details only to run Indrobe: to take payment, arrange delivery, pay creators, send order updates, answer your questions and prevent fraud. We do not sell your details.</p>
    <h2>Who we share it with</h2>
    <ul><li><strong>Razorpay</strong> takes your payment. We never see or store your card or UPI details.</li><li><strong>Shiprocket and the courier</strong> receive the delivery name, phone number and address, and the pickup address, so the parcel can be collected and delivered.</li><li><strong>The creator</strong> sees the buyer’s name, phone number and address for their order, so they can pack and send it.</li><li>Our hosting and database providers store the data for us.</li><li>We may share information if the law requires it.</li></ul>
    <h2>What is private</h2>
    <p>Payout details are stored separately and are never shown to buyers or other creators. Listing photos are shown only through short-lived links.</p>
    <h2>How long we keep it</h2>
    <p>We keep order records for as long as needed for accounts, tax and disputes, as the law requires. You can ask us to correct or delete your account details at any time by email. We may have to keep records of past orders.</p>
    <h2>Cookies</h2>
    <p>We use a small cookie to keep you signed in and to hold your place while you check out. We do not use it to track you across other sites.</p>
    <h2>Contact</h2>
    <p>For any privacy question, or to make a complaint about how your data is handled, write to <a className="text-link" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. We reply within 7 working days.</p>
  </Policy>;
}

export function TermsPage() {
  return <Policy label="THE RULES" title="Terms of use" subtitle="Plain terms for buying and selling on Indrobe.">
    <h2>What Indrobe is</h2>
    <p>Indrobe is a marketplace where creators sell pre-loved outfits they have worn, and buyers purchase them through a shared link. The piece is sold by the creator. Indrobe handles the payment, the courier and the payout.</p>
    <h2>Using your account</h2>
    <ul><li>You must be 18 or older.</li><li>Give true details and keep your sign-in private. You are responsible for what happens on your account.</li><li>We can pause or close an account that breaks these terms or is used to cheat others.</li></ul>
    <h2>For buyers</h2>
    <ul><li>The price you see is the price of the piece. Shipping is shown before you pay, and the total is what you pay.</li><li>When you start checkout, the piece is held for you for 15 minutes. After that it may be bought by someone else.</li><li>Pieces are one of a kind and sold as described. Returns are covered in our <a className="text-link" href="/returns">returns and refunds policy</a>.</li><li>Payments are taken by Razorpay. An order is confirmed only after the payment succeeds.</li></ul>
    <h2>For creators</h2>
    <ul><li>List only pieces that you own and have the right to sell. Photos and videos must be your own and must show the real piece and its real condition, including any flaws.</li><li>Indrobe keeps a commission of 12.5% of the item price. The buyer pays shipping separately, and it is not part of the commission.</li><li>Pack the piece carefully and mark it as ready as soon as it is packed. We arrange the courier pickup.</li><li>You are paid after the buyer has received the parcel. If a return or refund is approved because a piece was not as described, the payout for that order may be withheld or taken back.</li><li>You are responsible for any tax that applies to your earnings.</li></ul>
    <h2>Not allowed</h2>
    <p>Fake or stolen items, copies of branded goods, misleading photos or descriptions, and anything illegal.</p>
    <h2>Our responsibility</h2>
    <p>We work to keep Indrobe running, but we cannot promise it will never be interrupted. To the extent the law allows, our responsibility for any order is limited to the amount paid for that order. Nothing here limits your rights under Indian consumer law.</p>
    <h2>Changes and law</h2>
    <p>We may update these terms and will show the date above. These terms follow the laws of India. Please write to us first at <a className="text-link" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> so we can try to put things right.</p>
  </Policy>;
}
