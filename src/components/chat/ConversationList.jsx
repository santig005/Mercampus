'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';

import { usePolling } from '@/components/chat/ChatThread';
import { localizedHref } from '@/i18n/routing';
import { fetchFromApi } from '@/services/browserApi';

const POLL_MS = 15000;

/** T-41 prototype. The caller's conversations, as buyer and as seller. */
export default function ConversationList() {
  const t = useTranslations('Chat');
  const locale = useLocale();
  const [conversations, setConversations] = useState(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await fetchFromApi('/chat', { cache: 'no-store' });
      setConversations(data.conversations);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  usePolling(load, POLL_MS);

  return (
    <section className='mx-auto w-full max-w-2xl px-3'>
      <h1 className='title py-3'>{t('title')}</h1>

      {!conversations && !failed && (
        <div role='status' className='flex flex-col gap-2'>
          <span className='sr-only'>{t('loading')}</span>
          {[0, 1, 2].map(row => (
            <div key={row} className='skeleton h-20 w-full rounded-xl' />
          ))}
        </div>
      )}

      {failed && !conversations && (
        <div role='alert' className='flex flex-col items-center gap-4 py-16 text-center'>
          <p>{t('loadError')}</p>
          <button type='button' className='btn btn-primary' onClick={load}>
            {t('retry')}
          </button>
        </div>
      )}
      {failed && conversations && (
        <p role='status' className='pb-2 text-xs text-base-content/80'>
          {t('reconnecting')}
        </p>
      )}

      {conversations?.length === 0 && (
        <div className='flex flex-col items-center gap-3 py-16 text-center'>
          <h2 className='font-semibold'>{t('emptyTitle')}</h2>
          <p className='max-w-xs text-sm text-base-content/70'>{t('emptyBody')}</p>
          <Link href={localizedHref('/antojos', locale)} className='btn btn-primary'>
            {t('browse')}
          </Link>
        </div>
      )}

      {conversations?.length > 0 && (
        <ul className='flex flex-col gap-2'>
          {conversations.map(({ id, counterpart, productName, lastMessage, unread }) => (
            <li key={id}>
              <Link
                href={`/antojos/messages?c=${id}`}
                className='flex items-center gap-3 rounded-xl bg-base-100 p-3 text-base-content shadow-sm'
              >
                <span className='min-w-0 flex-1'>
                  <span className={`block truncate ${unread ? 'font-bold' : 'font-medium'}`}>
                    {counterpart ?? t('unknownPerson')}
                  </span>
                  <span className='block truncate text-xs text-base-content/70'>
                    {productName}
                  </span>
                  <span
                    className={`block truncate text-sm ${unread ? 'font-semibold' : 'text-base-content/70'}`}
                  >
                    {lastMessage.fromMe
                      ? t('you', { text: lastMessage.text })
                      : lastMessage.text}
                  </span>
                </span>
                <span className='flex shrink-0 flex-col items-end gap-2 text-xs text-base-content/70'>
                  {new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(
                    new Date(lastMessage.at)
                  )}
                  {unread && (
                    <span className='size-3 rounded-full bg-primary-orange'>
                      <span className='sr-only'>{t('unread')}</span>
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
