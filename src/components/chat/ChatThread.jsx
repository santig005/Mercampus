'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { TbChevronLeft, TbSend } from 'react-icons/tb';

import { localizedHref } from '@/i18n/routing';
import { fetchFromApi, jsonBody } from '@/services/browserApi';

const POLL_MS = 5000;
// Same value as CHAT_MESSAGE_MAX in src/lib/validators/chat.ts, which is what
// enforces it. Not imported: that file would bring Zod to the browser.
const MESSAGE_MAX = 1000;
const COUNTER_FROM = MESSAGE_MAX * 0.8;

/**
 * Calls `load` now and every `ms` after it settles. A hidden tab stops asking,
 * and asks at once when it comes back.
 */
export function usePolling(load, ms) {
  useEffect(() => {
    let timer;
    let stopped = false;
    let running = false;
    const tick = async () => {
      clearTimeout(timer);
      if (running || stopped || document.hidden) return;
      running = true;
      await load();
      running = false;
      if (!stopped) timer = setTimeout(tick, ms);
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [load, ms]);
}

function Bubble({ message, children }) {
  const locale = useLocale();
  const side = message.fromMe
    ? // Dark text: white on the brand orange is too faint for reading.
      'self-end rounded-br-sm bg-primary-orange text-[#1A1108]'
    : 'self-start rounded-bl-sm bg-base-100 dark:bg-base-300 text-base-content shadow-sm';
  return (
    <li className={`flex max-w-[82%] flex-col rounded-2xl px-3 py-2 ${side}`}>
      <p className='select-text whitespace-pre-wrap break-words text-[15px]'>
        {message.text}
      </p>
      <span className='self-end text-[11px] opacity-80'>
        {children ??
          new Intl.DateTimeFormat(locale, {
            day: 'numeric',
            month: 'short',
            hour: 'numeric',
            minute: '2-digit',
          }).format(new Date(message.at))}
      </span>
    </li>
  );
}

/**
 * T-41 prototype. One conversation, or with `draft` the first message about a
 * product, before any conversation exists.
 */
export default function ChatThread({ conversationId, draft }) {
  const t = useTranslations('Chat');
  const locale = useLocale();
  const router = useRouter();
  const [thread, setThread] = useState(null);
  // loading | ready | reconnecting | error | not-found
  const [status, setStatus] = useState(draft ? 'ready' : 'loading');
  const [text, setText] = useState('');
  // Messages the server has not confirmed: { key, text, state, reason }.
  const [outbox, setOutbox] = useState([]);
  const listRef = useRef(null);
  const atBottom = useRef(true);
  const lastRead = useRef(null);
  // Bumped by every send, so a poll that left before it cannot drop it.
  const version = useRef(0);

  const load = useCallback(async () => {
    if (!conversationId) return;
    const startedAt = version.current;
    try {
      const data = await fetchFromApi(`/chat/${conversationId}`, { cache: 'no-store' });
      if (startedAt === version.current) setThread(data);
      setStatus('ready');

      const last = data.messages.at(-1);
      if (last && !last.fromMe && last.id !== lastRead.current) {
        await fetchFromApi(`/chat/${conversationId}`, {
          method: 'PATCH',
          ...jsonBody({ lastMessageId: last.id }),
        });
        lastRead.current = last.id;
      }
    } catch (error) {
      if (error.status === 404) setStatus('not-found');
      else setStatus(current => (current === 'loading' || current === 'error' ? 'error' : 'reconnecting'));
    }
  }, [conversationId]);

  usePolling(load, POLL_MS);

  // After every render, not only on a new message: a failed send, the "no
  // connection" line and a taller text box all push the last message down.
  useEffect(() => {
    const list = listRef.current;
    if (list && atBottom.current) list.scrollTop = list.scrollHeight;
  });

  const deliver = async item => {
    const update = change =>
      setOutbox(items => items.map(i => (i.key === item.key ? { ...i, ...change } : i)));
    atBottom.current = true;
    update({ state: 'sending' });
    try {
      if (draft) {
        const started = await fetchFromApi('/chat', {
          method: 'POST',
          ...jsonBody({ productId: draft.productId, text: item.text }),
        });
        router.replace(`/antojos/messages?c=${started.conversationId}`);
        return;
      }
      const { message } = await fetchFromApi(`/chat/${conversationId}`, {
        method: 'POST',
        ...jsonBody({ text: item.text }),
      });
      version.current += 1;
      // A poll may already have brought it.
      setThread(current =>
        current.messages.some(m => m.id === message.id)
          ? current
          : { ...current, messages: [...current.messages, message] }
      );
      setOutbox(items => items.filter(i => i.key !== item.key));
    } catch (error) {
      update({ state: 'failed', reason: error.status === 429 ? 'tooMany' : 'sendFailed' });
    }
  };

  const over = text.trim().length - MESSAGE_MAX;
  // The first message creates the conversation, so there can only be one.
  const canSend = text.trim() && over <= 0 && !(draft && outbox.length);

  const submit = event => {
    event.preventDefault();
    if (!canSend) return;
    const item = { key: crypto.randomUUID(), text: text.trim(), state: 'sending' };
    setOutbox(items => [...items, item]);
    setText('');
    deliver(item);
  };

  const counterpart = draft
    ? draft.sellerName
    : thread && (thread.counterpart ?? t('unknownPerson'));
  const productName = draft?.productName ?? thread?.product.name;
  const isOpen = draft || thread;

  return (
    <section
      aria-label={t('thread')}
      // Layout's scroll area: the screen minus its 64px header and 1rem padding.
      className='mx-auto flex h-[calc(100dvh-80px)] w-full max-w-2xl flex-col'
    >
      <header className='flex items-center gap-2 border-b border-base-300 dark:border-base-content/20 px-2 pb-2'>
        <Link
          href={
            draft
              ? localizedHref(`/antojos/${draft.productId}`, locale)
              : '/antojos/messages'
          }
          aria-label={draft ? t('backToProduct') : t('back')}
          className='btn btn-circle btn-ghost'
        >
          <TbChevronLeft className='size-7' />
        </Link>
        <div className='min-w-0 flex-1'>
          <h1 className='truncate font-semibold'>{counterpart || t('title')}</h1>
          {productName && (
            <p className='truncate text-xs text-base-content/70'>
              {t('about', { product: productName })}
            </p>
          )}
        </div>
        {thread?.product.path && (
          <Link
            href={localizedHref(thread.product.path, locale)}
            className='btn btn-sm btn-ghost'
          >
            {t('viewProduct')}
          </Link>
        )}
      </header>

      {!isOpen && status === 'loading' && (
        <div role='status' className='flex flex-1 flex-col gap-3 p-4'>
          <span className='sr-only'>{t('loading')}</span>
          <div className='skeleton h-12 w-2/3 rounded-2xl' />
          <div className='skeleton h-16 w-3/5 self-end rounded-2xl' />
          <div className='skeleton h-10 w-1/2 rounded-2xl' />
        </div>
      )}
      {(status === 'not-found' || (!isOpen && status === 'error')) && (
        <div role='alert' className='flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center'>
          <p>{t(status === 'error' ? 'loadError' : 'notFound')}</p>
          {status === 'error' && (
            <button type='button' className='btn btn-primary' onClick={load}>
              {t('retry')}
            </button>
          )}
        </div>
      )}

      {isOpen && status !== 'not-found' && (
        <>
          <ol
            ref={listRef}
            onScroll={({ currentTarget: el }) => {
              atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
            }}
            aria-live='polite'
            // Focusable so the keyboard can scroll it.
            tabIndex={0}
            className='flex flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden p-3'
          >
            {(draft || thread.role === 'buyer') && (
              <li className='self-center rounded-lg bg-base-200 dark:bg-base-100 px-3 py-2 text-center text-xs text-base-content/80'>
                {t('buyerNotice')}
              </li>
            )}
            {draft && !outbox.length && (
              <li className='m-auto p-6 text-center text-base-content/70'>
                {t('firstMessage', { seller: draft.sellerName })}
              </li>
            )}
            {thread?.hasOlder && (
              <li className='self-center text-xs text-base-content/70'>{t('onlyRecent')}</li>
            )}
            {thread?.messages.map(message => <Bubble key={message.id} message={message} />)}
            {outbox.map(item => (
              <Bubble key={item.key} message={{ text: item.text, fromMe: true }}>
                {item.state === 'sending' ? (
                  t('sending')
                ) : (
                  <span role='alert' className='flex items-center gap-2 font-semibold'>
                    {t(item.reason)}
                    <button
                      type='button'
                      className='min-h-8 px-1 underline'
                      onClick={() => deliver(item)}
                    >
                      {t('retry')}
                    </button>
                  </span>
                )}
              </Bubble>
            ))}
          </ol>

          {status === 'reconnecting' && (
            <p role='status' className='px-3 py-1 text-center text-xs text-base-content/80'>
              {t('reconnecting')}
            </p>
          )}

          <form onSubmit={submit} className='border-t border-base-300 dark:border-base-content/20 px-3 pt-2'>
            <div className='flex items-end gap-2'>
              <textarea
                aria-label={t('inputLabel')}
                placeholder={t('placeholder')}
                aria-invalid={over > 0}
                rows={Math.min(4, 1 + Math.floor(text.length / 38))}
                className='textarea textarea-bordered min-h-12 flex-1 resize-none bg-base-100 text-base text-base-content'
                value={text}
                onChange={event => setText(event.target.value)}
              />
              <button
                type='submit'
                aria-label={t('send')}
                disabled={!canSend}
                className='btn btn-circle btn-primary'
              >
                <TbSend className='size-6' />
              </button>
            </div>
            {text.length > COUNTER_FROM && (
              <p className={`pt-1 text-xs ${over > 0 ? 'font-semibold' : 'text-base-content/70'}`}>
                {text.trim().length}/{MESSAGE_MAX}
                {over > 0 && ` · ${t('tooLong', { count: over })}`}
              </p>
            )}
          </form>
        </>
      )}
    </section>
  );
}
