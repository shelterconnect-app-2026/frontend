import { useEffect } from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { useDogChat } from './useDogChat';
import { fetchChatMessages, openChatSession, requestChatReply, sendChatMessage } from '../api/chat';
import { ApiError } from '../../../shared/lib/apiClient';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect: () => void | (() => void)) => require('react').useEffect(effect, [effect]),
}));
jest.mock('../api/chat', () => ({
  openChatSession: jest.fn(),
  fetchChatSession: jest.fn(),
  fetchChatMessages: jest.fn(),
  sendChatMessage: jest.fn(),
  requestChatReply: jest.fn(),
}));

const userMessage = { id: 'm1', role: 'USER', text: '안녕' };

test('a failed send keeps the text and resends it with the same clientMessageId', async () => {
  (openChatSession as jest.Mock).mockResolvedValue({ data: { id: 's1', canSend: true } });
  (fetchChatMessages as jest.Mock).mockResolvedValue({ data: [] });
  (sendChatMessage as jest.Mock)
    .mockRejectedValueOnce(new ApiError('NETWORK_ERROR', '연결이 끊겼어요', ''))
    .mockResolvedValueOnce({ data: userMessage });
  (requestChatReply as jest.Mock).mockResolvedValue({ data: { reply: { id: 'r1', role: 'ASSISTANT', text: '멍' } } });

  let chat!: ReturnType<typeof useDogChat>;
  function Probe() {
    const value = useDogChat('dog-1');
    useEffect(() => { chat = value; });
    return null;
  }
  await ReactTestRenderer.act(async () => { ReactTestRenderer.create(<Probe />); });

  let sent = true;
  await ReactTestRenderer.act(async () => { sent = await chat.send('안녕'); });
  expect(sent).toBe(false);
  expect(chat.state.status === 'ready' && chat.state.failedSend?.text).toBe('안녕');

  await ReactTestRenderer.act(async () => { sent = await chat.send('안녕'); });
  expect(sent).toBe(true);
  const [first, second] = (sendChatMessage as jest.Mock).mock.calls;
  expect(second[1]).toBe(first[1]);
  expect(chat.state.status === 'ready' && chat.state.failedSend).toBeNull();
  expect(chat.state.status === 'ready' && chat.state.messages.map(m => m.id)).toEqual(['m1', 'r1']);
});

async function mountChat() {
  const box: { chat?: ReturnType<typeof useDogChat> } = {};
  function Probe() {
    const value = useDogChat('dog-2');
    useEffect(() => { box.chat = value; });
    return null;
  }
  await ReactTestRenderer.act(async () => { ReactTestRenderer.create(<Probe />); });
  return box;
}

test('a reply still PENDING on open is asked for (not retried), and "다시 확인" keeps asking without retry', async () => {
  (requestChatReply as jest.Mock).mockReset();
  (openChatSession as jest.Mock).mockResolvedValue({ data: { id: 's2', canSend: true } });
  (fetchChatMessages as jest.Mock).mockResolvedValue({ data: [{ id: 'm2', role: 'USER', text: '산책 좋아해?', processingStatus: 'PENDING' }] });
  (requestChatReply as jest.Mock)
    .mockResolvedValueOnce({ data: { processingStatus: 'PENDING', retryable: false, failureCode: null, reply: null } })
    .mockResolvedValueOnce({ data: { processingStatus: 'COMPLETED', retryable: false, failureCode: null, reply: { id: 'r2', role: 'ASSISTANT', text: '좋아!' } } });

  const box = await mountChat();
  expect(requestChatReply).toHaveBeenLastCalledWith('s2', 'm2', false);
  expect(box.chat!.state.status === 'ready' && box.chat!.state.replyPending).toBe(true);

  await ReactTestRenderer.act(async () => { box.chat!.retrySend(); });
  expect(requestChatReply).toHaveBeenLastCalledWith('s2', 'm2', false);
  const state = box.chat!.state;
  expect(state.status === 'ready' && state.messages.map(m => m.id)).toEqual(['m2', 'r2']);
  expect(state.status === 'ready' && state.sendError).toBeNull();
});

test('a FAILED reply on open offers a real retry', async () => {
  (requestChatReply as jest.Mock).mockReset();
  (openChatSession as jest.Mock).mockResolvedValue({ data: { id: 's3', canSend: true } });
  (fetchChatMessages as jest.Mock).mockResolvedValue({ data: [{ id: 'm3', role: 'USER', text: '안녕', processingStatus: 'FAILED' }] });
  (requestChatReply as jest.Mock).mockResolvedValue({ data: { processingStatus: 'COMPLETED', retryable: false, failureCode: null, reply: { id: 'r3', role: 'ASSISTANT', text: '멍' } } });

  const box = await mountChat();
  expect(requestChatReply).not.toHaveBeenCalled();
  expect(box.chat!.state.status === 'ready' && box.chat!.state.retryableMessageId).toBe('m3');

  await ReactTestRenderer.act(async () => { box.chat!.retrySend(); });
  expect(requestChatReply).toHaveBeenLastCalledWith('s3', 'm3', true);
});
