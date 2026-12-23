'use client';

import { sendGAEvent } from '@next/third-parties/google';

import { countContact } from '@/services/contactService';

// T-144: the only way to build a "contact by WhatsApp" link to a seller, so no
// screen can forget to count it. A plain <a>: the browser opens WhatsApp by
// itself, also before this code has loaded.
//
// `place` is one of CONTACT_PLACES. `product` is left out when the contact comes
// from a store.
export default function WhatsAppContactLink({
  place,
  seller,
  product,
  message,
  children,
  ...anchorProps
}) {
  const handleClick = () => {
    countContact(product ? { place, productId: product._id } : { place, sellerId: seller?._id });

    if (product) {
      sendGAEvent('event', 'click_whatsapp_product', {
        action: 'Clicked WhatsApp Link',
        product_name: product.name,
        product_id: product._id,
        seller_name: seller?.businessName,
      });
    } else {
      sendGAEvent('event', 'click_whatsapp_seller', {
        action: 'Clicked WhatsApp Link',
        seller_name: seller?.businessName,
        seller_id: seller?._id,
      });
    }
  };

  return (
    <a
      target='_blank'
      {...anchorProps}
      href={`https://wa.me/+57${encodeURIComponent(
        seller?.phoneNumber || ''
      )}?text=${encodeURIComponent(message)}`}
      onClick={handleClick}
    >
      {children}
    </a>
  );
}
