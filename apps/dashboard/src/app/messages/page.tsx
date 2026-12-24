'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Code2,
  Image,
  MessageSquare,
  Mic,
  Paperclip,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sticker,
  User,
  Users,
  Video,
  X,
} from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { ClayIcon } from '@/components/ClayIcon';
import { EmptyState, ErrorState, SkeletonTable } from '@/components/States';
import {
  createSupabaseBrowserClient,
  getAdminAccessToken,
  isSupabaseConfigured,
} from '@/lib/supabase-browser';

interface MessageRow {
  id: string;
  sender_id: string;
  recipient: string;
  direction: 'inbound' | 'outbound';
  status: string;
  error_message?: string | null;
  external_message_id?: string | null;
  content: {
    text?: string;
    chatName?: string;
    phoneNumber?: string;
    participantName?: string;
    mediaType?: 'image' | 'video' | 'audio' | 'document' | 'sticker' | 'location' | 'contact';
    mediaUrl?: string;
    mimeType?: string;
    fileName?: string;
    media?: {
      type?: 'image' | 'video' | 'audio' | 'document';
      url?: string | null;
      path?: string | null;
      mimeType?: string | null;
      fileName?: string | null;
      caption?: string | null;
    };
    caption?: string;
    fileSize?: number;
  };
  created_at: string;
}

interface SenderOption {
  id: string;
  name: string;
  phone_number: string | null;
  connection_status: string;
}

interface ChatThread {
  key: string;
  senderId: string;
  chatId: string;
  displayName: string;
  phoneNumber?: string;
  isGroup: boolean;
  messages: MessageRow[];
  lastMessage: MessageRow;
}

const PINNED_STORAGE_KEY = 'numa_pinned_chats';

function normalizeDirectId(raw: string, phoneNumber?: string): string {
  if (phoneNumber) return phoneNumber;
  if (raw.includes('@s.whatsapp.net')) {
    return '+' + raw.split('@')[0].split(':')[0];
  }
  return raw;
}

function isGroupJid(raw: string): boolean {
  return raw.endsWith('@g.us');
}

function formatChatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function MessagesPage() {
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [senders, setSenders] = useState<SenderOption[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [pinnedKeys, setPinnedKeys] = useState<string[]>([]);
  const [chatFilter, setChatFilter] = useState<'all' | 'direct' | 'groups'>('all');
  const [search, setSearch] = useState('');
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [selectedSenderId, setSelectedSenderId] = useState<string>('');

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newSenderId, setNewSenderId] = useState('');
  const [newRecipient, setNewRecipient] = useState('');
  const [newFirstMsg, setNewFirstMsg] = useState('');
  const [rawMsg, setRawMsg] = useState<MessageRow | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [attachFile, setAttachFile] = useState<File | null>(null);
  const [attachType, setAttachType] = useState<'image' | 'video' | 'audio' | 'document' | 'sticker' | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = JSON.parse(window.localStorage.getItem(PINNED_STORAGE_KEY) ?? '[]');
        if (Array.isArray(saved)) setPinnedKeys(saved);
      } catch {
        // Ignore invalid storage
      }
    }
  }, []);

  function togglePin(key: string) {
    setPinnedKeys((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [key, ...prev];
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(next));
      }
      return next;
    });
  }

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const token = await getAdminAccessToken();
      if (!token) {
        setError('Please sign in at /login to view and send WhatsApp chats.');
        return;
      }
      const msgUrl = new URL('/api/admin/messages', window.location.origin);
      if (selectedSenderId) msgUrl.searchParams.set('sender_id', selectedSenderId);
      const [msgRes, senderRes] = await Promise.all([
        fetch(msgUrl.toString(), { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/admin/senders', { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (!msgRes.ok) {
        const errJson = (await msgRes.json().catch(() => null)) as { error?: string } | null;
        setError(errJson?.error ?? `Unable to load chats (HTTP ${msgRes.status}).`);
        return;
      }
      const msgJson = (await msgRes.json()) as { messages: MessageRow[] };
      setMessages(msgJson.messages);

      if (senderRes.ok) {
        const sJson = (await senderRes.json()) as { senders: SenderOption[] };
        setSenders(sJson.senders);
        setNewSenderId((prev) => {
          if (prev) return prev;
          const connected = sJson.senders.find((s) => s.connection_status === 'connected');
          return connected?.id ?? sJson.senders[0]?.id ?? '';
        });
        setSelectedSenderId((prev) =>
          prev ? prev : sJson.senders.find((s) => s.connection_status === 'connected')?.id ?? sJson.senders[0]?.id ?? '',
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load chats.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);

    // Perpetual fast refresh (1.5s when tab is visible)
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void load(true);
      }
    }, 1500);

    // Instant push via Supabase Realtime when configured
    if (!isSupabaseConfigured) {
      return () => clearInterval(timer);
    }

    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel('numa-messages-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        () => {
          void load(true);
        },
      )
      .subscribe();

    return () => {
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [load]);

  const senderMap = useMemo(() => new Map(senders.map((s) => [s.id, s])), [senders]);

  // Group strictly by (sender_id, groupJid | directPhone) and sort pinned first, then recency
  const threads = useMemo<ChatThread[]>(() => {
    const map = new Map<string, ChatThread>();
    const chronological = [...messages].sort((a, b) => {
      const diff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    });

    for (const m of chronological) {
      if (m.recipient.includes('@newsletter') || m.recipient.includes('@broadcast')) {
        continue;
      }
      const group = isGroupJid(m.recipient);
      const canonicalId = group ? m.recipient : normalizeDirectId(m.recipient, m.content?.phoneNumber);
      const key = `${m.sender_id}::${canonicalId}`;
      const existing = map.get(key);
      const resolvedName = m.content?.chatName;

      if (!existing) {
        map.set(key, {
          key,
          senderId: m.sender_id,
          chatId: canonicalId,
          displayName: resolvedName || (group ? `Group (${m.recipient.split('@')[0]})` : canonicalId),
          phoneNumber: group ? undefined : canonicalId,
          isGroup: group,
          messages: [m],
          lastMessage: m,
        });
      } else {
        if (resolvedName) existing.displayName = resolvedName;
        if (!group && m.content?.phoneNumber) existing.phoneNumber = m.content.phoneNumber;
        existing.messages.push(m);
        existing.lastMessage = m;
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const aPinned = pinnedKeys.includes(a.key);
      const bPinned = pinnedKeys.includes(b.key);
      if (aPinned !== bPinned) return aPinned ? -1 : 1;
      return (
        new Date(b.lastMessage.created_at).getTime() -
        new Date(a.lastMessage.created_at).getTime()
      );
    });
  }, [messages, pinnedKeys]);

  const filteredThreads = useMemo(() => {
    return threads.filter((t) => {
      if (chatFilter === 'groups' && !t.isGroup) return false;
      if (chatFilter === 'direct' && t.isGroup) return false;
      if (
        search &&
        !t.displayName.toLowerCase().includes(search.toLowerCase()) &&
        !(t.phoneNumber ?? '').toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [threads, chatFilter, search]);

  const activeThread = useMemo(
    () => threads.find((t) => t.key === activeKey) ?? null,
    [threads, activeKey],
  );

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length, activeKey]);

  async function sendToChat(
    senderId: string,
    to: string,
    text: string,
    media?: { type: 'image' | 'video' | 'audio' | 'document' | 'sticker'; url: string; mimeType?: string; fileName?: string; caption?: string },
  ) {
    const token = await getAdminAccessToken();
    if (!token) return;
    setSending(true);
    setError(null);

    const optimisticId = `opt-${Date.now()}`;
    const now = new Date().toISOString();
    const optimisticMsg: MessageRow = {
      id: optimisticId,
      sender_id: senderId,
      recipient: to,
      direction: 'outbound',
      status: 'queued',
      content: {
        text: media ? media.caption ?? text : text,
        ...(media
          ? {
              mediaType: media.type,
              mediaUrl: media.url,
              mimeType: media.mimeType,
              fileName: media.fileName,
            }
          : {}),
      },
      created_at: now,
    };

    setMessages((prev) => [optimisticMsg, ...prev]);
    if (activeKey === null || !threads.find((t) => t.key === `${senderId}::${to}`)) {
      setActiveKey(`${senderId}::${to}`);
    }

    try {
      const res = await fetch('/api/admin/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          sender_id: senderId,
          to,
          text: media ? media.caption ?? text : text,
          ...(media && {
            mediaType: media.type,
            mediaUrl: media.url,
            mimeType: media.mimeType,
            fileName: media.fileName,
          }),
        }),
      });
      const json = (await res.json()) as { error?: string; message_id?: string };
      if (!res.ok) {
        setError(json.error ?? 'Failed to send message.');
        setMessages((prev) =>
          prev.map((m) =>
            m.id === optimisticId ? { ...m, status: 'failed', error_message: json.error } : m,
          ),
        );
        return;
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === optimisticId
            ? {
                ...m,
                id: json.message_id ?? optimisticId,
                status: 'sent',
                external_message_id: json.message_id ?? null,
              }
            : m,
        ),
      );
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
      setMessages((prev) =>
        prev.map((m) =>
          m.id === optimisticId ? { ...m, status: 'failed' } : m,
        ),
      );
    } finally {
      setSending(false);
    }
  }

  async function handleReplySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeThread) return;
    const text = replyText.trim();
    if (!text && !attachFile) return;

    let mediaUrl = '';
    let mimeType = '';
    let fileName = '';
    if (attachFile) {
      const token = await getAdminAccessToken();
      if (!token) {
        setError('Please sign in at /login to upload media.');
        return;
      }
      setSending(true);
      try {
        const form = new FormData();
        form.append('file', attachFile);
        const upRes = await fetch('/api/admin/media', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: form,
        });
        const upJson = (await upRes.json()) as {
          url?: string;
          mime_type?: string;
          file_name?: string;
          error?: string;
        };
        if (!upRes.ok || !upJson.url) {
          setError(upJson.error ?? 'Failed to upload attachment.');
          setSending(false);
          return;
        }
        mediaUrl = upJson.url;
        mimeType = upJson.mime_type || attachFile.type;
        fileName = upJson.file_name || attachFile.name;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to upload attachment.');
        setSending(false);
        return;
      }
    }

    const media = attachFile
      ? {
          type: attachType!,
          url: mediaUrl,
          mimeType: mimeType || undefined,
          fileName: fileName || undefined,
          caption: text || undefined,
        }
      : undefined;

    setReplyText('');
    setAttachFile(null);
    setAttachType(null);
    await sendToChat(activeThread.senderId, activeThread.chatId, text, media);
  }

  async function handleNewChatSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newSenderId || !newRecipient.trim() || !newFirstMsg.trim()) return;
    const to = newRecipient.trim();
    const text = newFirstMsg.trim();
    setNewChatOpen(false);
    setNewRecipient('');
    setNewFirstMsg('');
    const keyId = isGroupJid(to) ? to : normalizeDirectId(to);
    setActiveKey(`${newSenderId}::${keyId}`);
    await sendToChat(newSenderId, to, text);
  }

  return (
    <DashboardShell>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: 24, fontWeight: 600, color: 'var(--ink)' }}>
            Chats
          </h1>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--mute)' }}>
            Ordered by pinned chats first, then most recent message.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="rc-btn-tertiary" onClick={() => void load(false)}>
            <RefreshCw size={14} />
            Refresh
          </button>
          <button type="button" className="rc-btn-primary" onClick={() => setNewChatOpen(true)}>
            <Plus size={15} />
            New Chat
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <label style={{ fontSize: 13, color: 'var(--mute)', margin: 0 }}>
            WhatsApp Number:
          </label>
          <select
            className="rc-select"
            value={selectedSenderId}
            onChange={(e) => {
              setSelectedSenderId(e.target.value);
              void load(false);
            }}
          >
            {senders.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.connection_status})
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div style={{ marginBottom: 16 }}>
          <ErrorState message={error} onRetry={() => void load(false)} />
        </div>
      )}

      {loading ? (
        <SkeletonTable rows={6} cols={3} />
      ) : threads.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          tone="green"
          title="No new messages yet"
          description="Numa captures new incoming and outgoing messages from the moment you link (old phone history isn't imported). Click Start New Chat or send a message to your WhatsApp number."
          ctaLabel="Start New Chat"
          onCtaClick={() => setNewChatOpen(true)}
        />
      ) : (
        <div className="wa-layout rc-card" style={{ padding: 0, overflow: 'hidden' }}>
          {/* Left Pane: Chats & Groups */}
          <aside className={`wa-sidebar ${activeThread ? 'wa-hide-mobile' : ''}`}>
            <div style={{ padding: 12, borderBottom: '1px solid var(--hairline)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <Search size={14} color="var(--mute)" style={{ position: 'absolute', left: 10 }} />
                <input
                  className="rc-input"
                  placeholder="Search chats, numbers, or groups..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ width: '100%', paddingLeft: 32 }}
                />
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'direct', label: 'Chats' },
                    { id: 'groups', label: 'Groups' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setChatFilter(tab.id)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 9999,
                      border: 'none',
                      fontSize: 12.5,
                      fontWeight: 500,
                      cursor: 'pointer',
                      background: chatFilter === tab.id ? 'var(--surface-card)' : 'transparent',
                      color: chatFilter === tab.id ? 'var(--on-dark)' : 'var(--mute)',
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto' }} data-lenis-prevent>
              {filteredThreads.map((t) => {
                const isActive = t.key === activeKey;
                const isPinned = pinnedKeys.includes(t.key);
                const senderLabel = senderMap.get(t.senderId)?.name ?? 'Sender';
                return (
                  <div
                    key={t.key}
                    onClick={() => setActiveKey(t.key)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '12px 14px',
                      borderBottom: '1px solid var(--hairline)',
                      background: isActive ? 'var(--surface-card)' : 'transparent',
                      cursor: 'pointer',
                    }}
                  >
                    <ClayIcon
                      icon={t.isGroup ? Users : User}
                      tone={t.isGroup ? 'blue' : 'green'}
                      size="sm"
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span
                          style={{
                            color: 'var(--ink)',
                            fontWeight: 500,
                            fontSize: 14,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {t.displayName}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                          {isPinned && <Pin size={12} color="var(--accent-blue)" />}
                          <span style={{ fontSize: 11, color: 'var(--ash)' }}>
                            {formatChatTime(t.lastMessage.created_at)}
                          </span>
                        </div>
                      </div>
                      <div
                        style={{
                          fontSize: 12.5,
                          color: 'var(--mute)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          marginTop: 2,
                        }}
                      >
                        {t.lastMessage.direction === 'outbound' ? 'You: ' : ''}
                        {t.lastMessage.content?.text ?? '—'}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--ash)', marginTop: 2 }}>
                        {t.phoneNumber && t.displayName !== t.phoneNumber ? `${t.phoneNumber} • ` : ''}
                        via {senderLabel}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Right Pane: Active WhatsApp Conversation */}
          <section className={`wa-thread ${!activeThread ? 'wa-hide-mobile' : ''}`}>
            {!activeThread ? (
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 32,
                  textAlign: 'center',
                  gap: 12,
                }}
              >
                <ClayIcon icon={MessageSquare} tone="neutral" size="lg" />
                <div style={{ color: 'var(--ink)', fontWeight: 500, fontSize: 16 }}>
                  Select a chat or group
                </div>
                <div style={{ color: 'var(--mute)', fontSize: 13.5, maxWidth: 320 }}>
                  Choose a conversation on the left to read messages in chronological order and reply
                  in real time.
                </div>
              </div>
            ) : (
              <>
                <div
                  style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid var(--hairline)',
                    background: 'var(--surface-elevated)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <button
                      type="button"
                      className="wa-back-btn"
                      onClick={() => setActiveKey(null)}
                      aria-label="Back to chats"
                    >
                      <ArrowLeft size={16} />
                    </button>
                    <ClayIcon
                      icon={activeThread.isGroup ? Users : User}
                      tone={activeThread.isGroup ? 'blue' : 'green'}
                      size="sm"
                    />
                    <div>
                      <div style={{ color: 'var(--ink)', fontWeight: 500, fontSize: 15 }}>
                        {activeThread.displayName}
                        {activeThread.phoneNumber && activeThread.displayName !== activeThread.phoneNumber && (
                          <span style={{ marginLeft: 8, fontSize: 12.5, fontWeight: 400, color: 'var(--mute)' }}>
                            {activeThread.phoneNumber}
                          </span>
                        )}
                      </div>
                      <div style={{ color: 'var(--mute)', fontSize: 12 }}>
                        via {senderMap.get(activeThread.senderId)?.name ?? activeThread.senderId}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="rc-btn-tertiary"
                    style={{ height: 32, padding: '0 10px', fontSize: 12 }}
                    onClick={() => togglePin(activeThread.key)}
                  >
                    {pinnedKeys.includes(activeThread.key) ? (
                      <>
                        <PinOff size={13} /> Unpin
                      </>
                    ) : (
                      <>
                        <Pin size={13} /> Pin Chat
                      </>
                    )}
                  </button>
                </div>

                {/* Chat Bubbles with Date Separators */}
                <div
                  data-lenis-prevent
                  style={{
                    flex: 1,
                    overflowY: 'auto',
                    padding: '18px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    background: 'var(--canvas)',
                  }}
                >
                  {activeThread.messages.map((m, idx) => {
                    const isOut = m.direction === 'outbound';
                    const dayLabel = formatDayLabel(m.created_at);
                    const prevDay =
                      idx > 0 ? formatDayLabel(activeThread.messages[idx - 1].created_at) : null;
                    const showDatePill = dayLabel !== prevDay;

                    return (
                      <div key={m.id}>
                        {showDatePill && (
                          <div style={{ display: 'flex', justifyContent: 'center', margin: '10px 0' }}>
                            <span className="rc-badge">{dayLabel}</span>
                          </div>
                        )}
                        <div style={{ display: 'flex', justifyContent: isOut ? 'flex-end' : 'flex-start' }}>
                          <div
                            onClick={() => setRawMsg(m)}
                            title="Click to inspect raw message JSON"
                            style={{
                              maxWidth: '78%',
                              padding: '9px 12px',
                              borderRadius: 12,
                              borderTopRightRadius: isOut ? 3 : 12,
                              borderTopLeftRadius: isOut ? 12 : 3,
                              background: isOut ? 'rgba(20, 83, 45, 0.55)' : 'var(--surface-elevated)',
                              border: '1px solid',
                              borderColor: isOut ? 'rgba(89, 212, 153, 0.28)' : 'var(--hairline)',
                              cursor: 'pointer',
                            }}
                          >
                            {!isOut && activeThread.isGroup && m.content?.participantName && (
                              <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--accent-blue)', marginBottom: 3 }}>
                                {m.content.participantName}
                              </div>
                            )}
                            {(() => {
                              const content = m.content ?? {};
                              const mediaType = content.media?.type ?? content.mediaType;
                              const mediaUrl = content.media?.url ?? content.mediaUrl ?? undefined;
                              const fileName = content.media?.fileName ?? content.fileName ?? undefined;
                              const caption = content.media?.caption ?? content.caption ?? undefined;

                              if (mediaType === 'image' && mediaUrl) {
                                return (
                                  <div style={{ maxWidth: '200px' }}>
                                    <img
                                      src={mediaUrl}
                                      alt="Image"
                                      style={{
                                        width: '100%',
                                        borderRadius: 10,
                                        display: 'block',
                                      }}
                                    />
                                    {caption && (
                                      <div style={{ fontSize: 13, color: 'var(--ink)', marginTop: 4 }}>
                                        {caption}
                                      </div>
                                    )}
                                  </div>
                                );
                              }

                              if (mediaType === 'video' && mediaUrl) {
                                return (
                                  <div style={{ maxWidth: '200px' }}>
                                    <video
                                      src={mediaUrl}
                                      controls
                                      style={{ width: '100%', borderRadius: 10, display: 'block' }}
                                    />
                                    {caption && (
                                      <div style={{ fontSize: 13, color: 'var(--ink)', marginTop: 4 }}>
                                        {caption}
                                      </div>
                                    )}
                                  </div>
                                );
                              }

                              if (mediaType === 'audio' && mediaUrl) {
                                return (
                                  <div style={{ width: '200px' }}>
                                    <audio
                                      src={mediaUrl}
                                      controls
                                      style={{ width: '100%', display: 'block' }}
                                    />
                                    {caption && (
                                      <div style={{ fontSize: 13, color: 'var(--ink)', marginTop: 4 }}>
                                        {caption}
                                      </div>
                                    )}
                                  </div>
                                );
                              }

                              if (mediaType === 'sticker' && mediaUrl) {
                                return (
                                  <div style={{ maxWidth: '120px' }}>
                                    <img
                                      src={mediaUrl}
                                      alt="Sticker"
                                      style={{
                                        width: '100%',
                                        borderRadius: 8,
                                        display: 'block',
                                      }}
                                    />
                                  </div>
                                );
                              }

                              if (mediaType === 'document') {
                                return (
                                  <div
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: 8,
                                      padding: '8px 12px',
                                      borderRadius: 10,
                                      background: isOut ? 'rgba(20, 83, 45, 0.55)' : 'var(--surface-elevated)',
                                      border: '1px solid',
                                      borderColor: isOut ? 'rgba(89, 212, 153, 0.28)' : 'var(--hairline)',
                                    }}
                                  >
                                    <Paperclip size={14} />
                                    <div style={{ fontSize: 13, color: 'var(--ink)' }}>
                                      {fileName || 'Document'}
                                    </div>
                                    {mediaUrl && (
                                      <a
                                        href={mediaUrl}
                                        download
                                        style={{
                                          fontSize: 12,
                                          color: 'var(--accent-blue)',
                                          textDecoration: 'underline',
                                          marginLeft: 'auto',
                                        }}
                                      >
                                        Download
                                      </a>
                                    )}
                                    {caption && (
                                      <div style={{ fontSize: 12, color: 'var(--mute)', marginTop: 2 }}>
                                        {caption}
                                      </div>
                                    )}
                                  </div>
                                );
                              }

                              if (mediaType === 'location') {
                                return (
                                  <div style={{ fontSize: 13, color: 'var(--ink)' }}>
                                    📍 Location
                                    {caption && (
                                      <div style={{ fontSize: 12, color: 'var(--mute)', marginTop: 2 }}>
                                        {caption}
                                      </div>
                                    )}
                                  </div>
                                );
                              }

                              if (mediaType === 'contact') {
                                return (
                                  <div style={{ fontSize: 13, color: 'var(--ink)' }}>
                                    👤 Contact
                                    {caption && (
                                      <div style={{ fontSize: 12, color: 'var(--mute)', marginTop: 2 }}>
                                        {caption}
                                      </div>
                                    )}
                                  </div>
                                );
                              }

                              return (
                                <div style={{ fontSize: 14, color: 'var(--ink)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                                  {content.text ?? '—'}
                                </div>
                              );
                            })()}
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'flex-end',
                                gap: 4,
                                marginTop: 4,
                                fontSize: 11,
                                color: 'var(--mute)',
                              }}
                            >
                              <span>{formatChatTime(m.created_at)}</span>
                              {isOut && (
                                m.status === 'delivered' || m.status === 'read' ? (
                                  <CheckCheck size={13} color={m.status === 'read' ? 'var(--accent-blue)' : 'var(--accent-green)'} />
                                ) : (
                                  <Check size={13} color="var(--mute)" />
                                )
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={threadEndRef} />
                </div>

                <form
                  onSubmit={handleReplySubmit}
                  style={{
                    padding: 12,
                    borderTop: '1px solid var(--hairline)',
                    background: 'var(--surface-elevated)',
                    display: 'flex',
                    gap: 8,
                    alignItems: 'flex-end',
                  }}
                >
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 32,
                      height: 32,
                      borderRadius: 8,
                      background: 'var(--surface)',
                      border: '1px solid var(--hairline)',
                      cursor: 'pointer',
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }}
                  >
                    <Paperclip size={16} />
                    <input
                      ref={fileInputRef}
                      type="file"
                      style={{ display: 'none' }}
                      accept="image/*,video/*,audio/*,application/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setAttachFile(file);
                        if (file.type.startsWith('image/')) setAttachType('image');
                        else if (file.type.startsWith('video/')) setAttachType('video');
                        else if (file.type.startsWith('audio/')) setAttachType('audio');
                        else setAttachType('document');
                      }}
                    />
                  </label>
                  {attachFile && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '6px 10px',
                        background: 'var(--surface)',
                        border: '1px solid var(--hairline)',
                        borderRadius: 8,
                      }}
                    >
                      {attachType === 'image' ? (
                        <Image size={14} style={{ color: 'var(--accent-blue)' }} />
                      ) : attachType === 'video' ? (
                        <Video size={14} style={{ color: 'var(--accent-blue)' }} />
                      ) : attachType === 'audio' ? (
                        <Mic size={14} style={{ color: 'var(--accent-blue)' }} />
                      ) : attachType === 'sticker' ? (
                        <Sticker size={14} style={{ color: 'var(--accent-blue)' }} />
                      ) : (
                        <Paperclip size={14} style={{ color: 'var(--accent-blue)' }} />
                      )}
                      <span style={{ fontSize: 12, color: 'var(--ink)', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {attachFile.name}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setAttachFile(null);
                          setAttachType(null);
                        }}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--mute)',
                          cursor: 'pointer',
                          padding: 2,
                        }}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  )}
                  <input
                    className="rc-input"
                    placeholder={`Message ${activeThread.displayName}...`}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <button
                    type="submit"
                    className="rc-btn-primary"
                    disabled={sending || (!replyText.trim() && !attachFile)}
                  >
                    <Send size={14} />
                    {sending ? 'Sending...' : 'Send'}
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      )}

      {/* New Chat Modal */}
      {newChatOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 70,
            background: 'rgba(0,0,0,0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => setNewChatOpen(false)}
        >
          <div
            className="rc-card"
            style={{ maxWidth: 440, width: '100%' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, color: 'var(--ink)', fontSize: 18 }}>Start New WhatsApp Chat</h3>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--mute)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleNewChatSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <select
                className="rc-select"
                value={newSenderId}
                onChange={(e) => setNewSenderId(e.target.value)}
                required
              >
                <option value="" disabled>Select connected sender...</option>
                {senders.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.connection_status})
                  </option>
                ))}
              </select>
              <input
                className="rc-input"
                placeholder="Phone (+2348012345678) or Group JID (12345@g.us)"
                value={newRecipient}
                onChange={(e) => setNewRecipient(e.target.value)}
                required
              />
              <input
                className="rc-input"
                placeholder="Type your message..."
                value={newFirstMsg}
                onChange={(e) => setNewFirstMsg(e.target.value)}
                required
              />
              <button type="submit" className="rc-btn-primary" disabled={sending || !newSenderId}>
                <Send size={14} />
                {sending ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Raw JSON Message Inspector */}
      {rawMsg && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 75,
            background: 'rgba(0,0,0,0.68)',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
          onClick={() => setRawMsg(null)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 400,
              background: 'var(--surface)',
              borderLeft: '1px solid var(--hairline)',
              padding: 24,
              overflowY: 'auto',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Code2 size={16} color="var(--mute)" />
                <h3 style={{ margin: 0, color: 'var(--ink)', fontSize: 16 }}>Raw Message JSON</h3>
              </div>
              <button
                type="button"
                onClick={() => setRawMsg(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--mute)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>
            <pre style={{ margin: 0, padding: 14, borderRadius: 8, background: 'var(--canvas)', border: '1px solid var(--hairline)', fontSize: 12.5, overflowX: 'auto' }}>
              <code>{JSON.stringify(rawMsg, null, 2)}</code>
            </pre>
          </div>
        </div>
      )}

      <style jsx>{`
        .wa-layout {
          display: grid;
          grid-template-columns: 320px minmax(0, 1fr);
          height: calc(100vh - 150px);
          min-height: 520px;
        }
        .wa-sidebar {
          border-right: 1px solid var(--hairline);
          display: flex;
          flex-direction: column;
          min-height: 0;
        }
        .wa-thread {
          display: flex;
          flex-direction: column;
          min-height: 0;
        }
        .wa-back-btn {
          display: none;
          background: transparent;
          border: 1px solid var(--hairline);
          border-radius: 6px;
          color: var(--ink);
          width: 32px;
          height: 32px;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        @media (max-width: 768px) {
          .wa-layout {
            grid-template-columns: 1fr;
            height: calc(100vh - 170px);
          }
          .wa-hide-mobile {
            display: none !important;
          }
          .wa-back-btn {
            display: inline-flex;
          }
        }
      `}</style>
    </DashboardShell>
  );
}
