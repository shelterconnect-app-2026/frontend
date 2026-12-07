import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { fetchChatMessages, fetchChatSession, openChatSession, requestChatReply, sendChatMessage } from '../api/chat';
import { generateClientMessageId } from '../../../shared/lib/clientId';
import { ApiError } from '../../../shared/lib/apiClient';
import type { ChatMessage, ChatSession } from '../types';

export type DogChatState =
  | { status: 'loading' }
  | { status: 'error'; message: string; code: string | null }
  | {
      status: 'ready';
      session: ChatSession;
      messages: ChatMessage[];
      sending: boolean;
      sendError: string | null;
      /** The USER message whose reply can be asked for again (failed with retryable=true, or outcome unknown). */
      retryableMessageId: string | null;
      /** The reply's outcome isn't known (still generating server-side, or the request was cut off):
       * asking again checks its status instead of starting a new — billed — attempt. */
      replyPending: boolean;
      /** A message the server never confirmed — resent with the same clientMessageId so it can't duplicate. */
      failedSend: { text: string; clientMessageId: string } | null;
    };

/** Opens (or resumes) a dog's chat session and sends messages through it (docs/chat-storage-api.md, docs/grounded-chat-api.md). */
export function useDogChat(dogId: string, existingSessionId?: string) {
  const [state, setState] = useState<DogChatState>({ status: 'loading' });
  const loadedChatKey = useRef<string | null>(null);
  const attemptedChatKey = useRef<string | null>(null);
  const retryAfterFocus = useRef(false);
  const chatKey = `${dogId}:${existingSessionId ?? 'new'}`;

  const load = useCallback(() => {
    let cancelled = false;
    attemptedChatKey.current = chatKey;
    loadedChatKey.current = null;
    setState({ status: 'loading' });

    (async () => {
      try {
        const { data: session } = existingSessionId
          ? await fetchChatSession(existingSessionId)
          : await openChatSession(dogId);
        const { data: messages } = await fetchChatMessages(session.id, { limit: 50 });
        if (!cancelled) {
          const lastMessage = messages.at(-1);
          const unanswered = lastMessage?.role === 'USER' && lastMessage.processingStatus !== 'COMPLETED' ? lastMessage : null;
          loadedChatKey.current = chatKey;
          // FAILED → offer a retry. PENDING → the reply may still be generating (or /reply was never
          // called), so ask for it without `retry` — the server answers 202 while it's in progress.
          const pending = unanswered?.processingStatus === 'PENDING';
          setState({
            status: 'ready', session, messages, sending: pending,
            sendError: unanswered && !pending ? '이전 메시지의 답변을 받지 못했어요.' : null,
            retryableMessageId: unanswered && !pending ? unanswered.id : null,
            replyPending: false,
            failedSend: null,
          });
          if (unanswered && pending) requestReplyRef.current(session.id, unanswered, false);
        }
      } catch (err) {
        if (!cancelled) {
          setState({
            status: 'error',
            message: err instanceof ApiError ? err.message : String(err),
            code: err instanceof ApiError ? err.code : null,
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [chatKey, dogId, existingSessionId]);

  // Load on first entry, or retry a previous failure after returning from sign-in.
  // Keep the ready session and messages when returning from profile/menu screens so
  // the chat does not flash a loader or re-fetch its history on every focus.
  useFocusEffect(useCallback(() => {
    if (loadedChatKey.current === chatKey) return undefined;
    if (attemptedChatKey.current === chatKey && !retryAfterFocus.current) return undefined;
    retryAfterFocus.current = false;
    return load();
  }, [chatKey, load]));

  const retryOnNextFocus = useCallback(() => {
    retryAfterFocus.current = true;
  }, []);

  const requestReply = useCallback(async (sessionId: string, userMessage: ChatMessage, retry: boolean) => {
    try {
      const { data: result } = await requestChatReply(sessionId, userMessage.id, retry);
      setState(prev => {
        if (prev.status !== 'ready') {
          return prev;
        }
        const reply = result.reply;
        const messages = reply && !prev.messages.some(m => m.id === reply.id) ? [...prev.messages, reply] : prev.messages;
        const pending = !reply && result.processingStatus === 'PENDING';
        return {
          ...prev,
          messages,
          sending: false,
          sendError: reply ? null : pending ? '답변을 만드는 중이에요. 잠시 후 다시 확인해 주세요.' : result.failureCode ?? '답변을 받지 못했어요',
          retryableMessageId: !reply && (pending || result.retryable) ? userMessage.id : null,
          replyPending: pending,
        };
      });
    } catch (err) {
      // The request may have been cut off after the server started generating — check before retrying.
      const message = err instanceof ApiError ? err.message : String(err);
      setState(prev =>
        prev.status === 'ready'
          ? { ...prev, sending: false, sendError: message, retryableMessageId: userMessage.id, replyPending: true }
          : prev,
      );
    }
  }, []);
  const requestReplyRef = useRef(requestReply);
  requestReplyRef.current = requestReply;

  /** Resolves true once the server has stored the message (the reply may still fail separately). */
  const send = useCallback(
    async (text: string): Promise<boolean> => {
      if (state.status !== 'ready' || state.sending || !state.session.canSend) {
        return false;
      }
      const sessionId = state.session.id;
      const clientMessageId =
        state.failedSend?.text === text ? state.failedSend.clientMessageId : generateClientMessageId();
      setState(prev => (prev.status === 'ready' ? { ...prev, sending: true, sendError: null, failedSend: null } : prev));

      let userMessage: ChatMessage;
      try {
        ({ data: userMessage } = await sendChatMessage(sessionId, clientMessageId, text));
      } catch (err) {
        const message = err instanceof ApiError ? err.message : String(err);
        setState(prev =>
          prev.status === 'ready'
            ? { ...prev, sending: false, sendError: message, failedSend: { text, clientMessageId } }
            : prev,
        );
        return false;
      }
      setState(prev =>
        prev.status === 'ready' && !prev.messages.some(m => m.id === userMessage.id)
          ? { ...prev, messages: [...prev.messages, userMessage] }
          : prev,
      );
      // Blocks until the AI call finishes (or fails) server-side — no polling.
      await requestReply(sessionId, userMessage, false);
      return true;
    },
    [state, requestReply],
  );

  const retrySend = useCallback(() => {
    if (state.status !== 'ready' || state.sending || !state.retryableMessageId) {
      return;
    }
    const userMessage = state.messages.find(m => m.id === state.retryableMessageId);
    if (!userMessage) {
      return;
    }
    setState(prev => (prev.status === 'ready' ? { ...prev, sending: true, sendError: null } : prev));
    requestReply(state.session.id, userMessage, !state.replyPending);
  }, [state, requestReply]);

  return { state, send, retrySend, retryOnNextFocus };
}
