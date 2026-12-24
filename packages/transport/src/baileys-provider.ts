import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  type WASocket,
  type WAMessage,
} from 'baileys';
import pino from 'pino';
import type { ConnectionStatus } from '@numa/shared';
import { type DatabaseAuthStore, useDatabaseAuthState } from './auth-store.js';
import type {
  ConnectionUpdateHandler,
  IncomingMessageHandler,
  MediaPayload,
  MessageType,
  OutboundMessageResult,
  PairingChallenge,
  WhatsAppProvider,
} from './types.js';

interface SenderSession {
  senderId: string;
  socket: WASocket | null;
  status: ConnectionStatus;
  latestQr: string | null;
  phoneNumber?: string;
  reconnectTimer?: NodeJS.Timeout;
  isDisconnecting: boolean;
}

export interface BaileysProviderOptions {
  authStore: DatabaseAuthStore;
  masterKey: Buffer;
  socketFactory?: typeof makeWASocket;
}

function toWhatsAppJid(recipient: string): string {
  if (recipient.includes('@')) return recipient;
  const digits = recipient.replace(/[^\d]/g, '');
  if (!digits) {
    throw new Error(`Invalid recipient phone number: ${recipient}`);
  }
  return `${digits}@s.whatsapp.net`;
}

function unwrapMessageContent(
  m: WAMessage['message'] | null | undefined,
): WAMessage['message'] | undefined {
  let current = m ?? undefined;
  for (let depth = 0; depth < 5 && current; depth++) {
    if (current.ephemeralMessage?.message) {
      current = current.ephemeralMessage.message;
    } else if (current.viewOnceMessage?.message) {
      current = current.viewOnceMessage.message;
    } else if (current.viewOnceMessageV2?.message) {
      current = current.viewOnceMessageV2.message;
    } else if (current.viewOnceMessageV2Extension?.message) {
      current = current.viewOnceMessageV2Extension.message;
    } else if (current.documentWithCaptionMessage?.message) {
      current = current.documentWithCaptionMessage.message;
    } else if (current.editedMessage?.message?.protocolMessage?.editedMessage) {
      current = current.editedMessage.message.protocolMessage.editedMessage;
    } else {
      break;
    }
  }
  return current;
}

function extractTextFromMessage(msg: WAMessage): string | undefined {
  const m = unwrapMessageContent(msg.message);
  if (!m) return undefined;

  const text =
    m.conversation ??
    m.extendedTextMessage?.text ??
    m.imageMessage?.caption ??
    m.videoMessage?.caption ??
    m.documentMessage?.caption ??
    m.buttonsResponseMessage?.selectedDisplayText ??
    m.listResponseMessage?.title ??
    m.templateButtonReplyMessage?.selectedDisplayText;

  if (text) return text;
  if (m.imageMessage) return '[Photo]';
  if (m.videoMessage) return '[Video]';
  if (m.audioMessage) return m.audioMessage.ptt ? '[Voice note]' : '[Audio]';
  if (m.documentMessage) return `[Document: ${m.documentMessage.fileName ?? 'file'}]`;
  if (m.stickerMessage) return '[Sticker]';
  if (m.locationMessage || m.liveLocationMessage) return '[Location]';
  if (m.contactMessage || m.contactsArrayMessage) return '[Contact]';
  return undefined;
}

function extractMediaFromMessage(
  msg: WAMessage,
): {
  messageType: MessageType;
  mediaUrl?: string;
  mimeType?: string;
  fileName?: string;
  caption?: string;
  fileSize?: number;
} | null {
  const m = unwrapMessageContent(msg.message) as Record<string, unknown>;
  if (!m) return null;

  // Image
  if ((m as { imageMessage?: unknown }).imageMessage) {
    const img = (m as { imageMessage: Record<string, unknown> }).imageMessage;
    return {
      messageType: 'image' as MessageType,
      mediaUrl: (img.url ?? undefined) as string | undefined,
      mimeType: (img.mimetype ?? undefined) as string | undefined,
      fileName: (img.fileName ?? undefined) as string | undefined,
      caption: (img.caption ?? undefined) as string | undefined,
      fileSize: (img.fileLength as number | undefined) ?? undefined,
    };
  }

  // Video
  if ((m as { videoMessage?: unknown }).videoMessage) {
    const vid = (m as { videoMessage: Record<string, unknown> }).videoMessage;
    return {
      messageType: 'video' as MessageType,
      mediaUrl: (vid.url ?? undefined) as string | undefined,
      mimeType: (vid.mimetype ?? undefined) as string | undefined,
      fileName: (vid.fileName ?? undefined) as string | undefined,
      caption: (vid.caption ?? undefined) as string | undefined,
      fileSize: (vid.fileLength as number | undefined) ?? undefined,
    };
  }

  // Audio
  if ((m as { audioMessage?: unknown }).audioMessage) {
    const aud = (m as { audioMessage: Record<string, unknown> }).audioMessage;
    return {
      messageType: 'audio' as MessageType,
      mediaUrl: (aud.url ?? undefined) as string | undefined,
      mimeType: (aud.mimetype ?? undefined) as string | undefined,
      fileName: (aud.fileName ?? undefined) as string | undefined,
      caption: undefined,
      fileSize: (aud.fileLength as number | undefined) ?? undefined,
    };
  }

  // Document
  if ((m as { documentMessage?: unknown }).documentMessage) {
    const doc = (m as { documentMessage: Record<string, unknown> }).documentMessage;
    return {
      messageType: 'document' as MessageType,
      mediaUrl: (doc.url ?? undefined) as string | undefined,
      mimeType: (doc.mimetype ?? undefined) as string | undefined,
      fileName: (doc.fileName ?? undefined) as string | undefined,
      caption: (doc.caption ?? undefined) as string | undefined,
      fileSize: (doc.fileLength as number | undefined) ?? undefined,
    };
  }

  // Sticker
  if ((m as { stickerMessage?: unknown }).stickerMessage) {
    const stk = (m as { stickerMessage: Record<string, unknown> }).stickerMessage;
    return {
      messageType: 'sticker' as MessageType,
      mediaUrl: (stk.url ?? undefined) as string | undefined,
      mimeType: (stk.mimetype ?? undefined) as string | undefined,
      fileName: undefined,
      caption: undefined,
      fileSize: (stk.fileLength as number | undefined) ?? undefined,
    };
  }

  // Location
  if (m.locationMessage || m.liveLocationMessage) {
    return {
      messageType: 'location',
      mediaUrl: undefined,
      mimeType: undefined,
      fileName: undefined,
      caption: undefined,
      fileSize: undefined,
    };
  }

  // Contact
  if (m.contactMessage) {
    const contact = m.contactMessage as { displayName?: string };
    return {
      messageType: 'contact' as MessageType,
      mediaUrl: undefined,
      mimeType: undefined,
      fileName: undefined,
      caption: contact.displayName ?? undefined,
      fileSize: undefined,
    };
  }

  if (m.contactsArrayMessage) {
    const contacts = m.contactsArrayMessage as { contacts: { displayName?: string }[] };
    return {
      messageType: 'contact' as MessageType,
      mediaUrl: undefined,
      mimeType: undefined,
      fileName: undefined,
      caption: contacts.contacts
        ?.map((c) => c.displayName)
        .join(', ') ?? undefined,
      fileSize: undefined,
    };
  }

  return null;
}

export class BaileysProvider implements WhatsAppProvider {
  private readonly sessions = new Map<string, SenderSession>();
  private readonly groupSubjectCache = new Map<string, string>();
  private readonly contactNameCache = new Map<string, string>();
  private readonly lidToPhoneCache = new Map<string, string>();
  private cachedVersion: { version: [number, number, number]; fetchedAt: number } | null = null;
  private readonly incomingHandlers = new Set<IncomingMessageHandler>();
  private readonly connectionHandlers = new Set<ConnectionUpdateHandler>();
  private readonly logger = pino({ level: 'info' });
  private readonly socketFactory: typeof makeWASocket;

  constructor(private readonly options: BaileysProviderOptions) {
    this.socketFactory = options.socketFactory ?? makeWASocket;
  }

  onIncomingMessage(handler: IncomingMessageHandler): void {
    this.incomingHandlers.add(handler);
  }

  onConnectionUpdate(handler: ConnectionUpdateHandler): void {
    this.connectionHandlers.add(handler);
  }

  getConnectionStatus(senderId: string): ConnectionStatus {
    return this.sessions.get(senderId)?.status ?? 'disconnected';
  }

  async createSession(senderId: string): Promise<void> {
    const existing = this.sessions.get(senderId);
    if (existing?.status === 'logged_out') {
      await this.options.authStore.deleteSession(senderId);
    }
    await this.startSocket(senderId);
  }

  async restoreSession(senderId: string): Promise<void> {
    const existing = await this.options.authStore.getCredentials(senderId);
    if (!existing) {
      throw new Error(`No persisted credentials found for sender "${senderId}".`);
    }
    await this.startSocket(senderId);
  }

  async disconnectSession(senderId: string): Promise<void> {
    const session = this.sessions.get(senderId);
    if (!session) return;

    session.isDisconnecting = true;
    if (session.reconnectTimer) {
      clearTimeout(session.reconnectTimer);
      session.reconnectTimer = undefined;
    }

    try {
      session.socket?.end(undefined);
    } catch {
      // Ignore socket close errors during explicit disconnect
    }

    session.socket = null;
    session.latestQr = null;
    this.updateStatus(senderId, 'disconnected');
  }

  async getPairingChallenge(
    senderId: string,
    phoneNumber?: string,
  ): Promise<PairingChallenge | null> {
    const session = this.sessions.get(senderId);
    if (!session) return null;

    if (phoneNumber && session.socket) {
      const digits = phoneNumber.replace(/[^\d]/g, '');
      const code = await session.socket.requestPairingCode(digits);
      return { senderId, method: 'pairing_code', value: code };
    }

    if (session.latestQr) {
      return { senderId, method: 'qr', value: session.latestQr };
    }

    return null;
  }

  async sendTextMessage(
    senderId: string,
    to: string,
    text: string,
  ): Promise<OutboundMessageResult> {
    const session = this.sessions.get(senderId);
    if (!session || !session.socket || session.status !== 'connected') {
      throw new Error(
        `Sender "${senderId}" is not connected (status: ${session?.status ?? 'disconnected'}).`,
      );
    }

    const jid = toWhatsAppJid(to);
    const sent = await session.socket.sendMessage(jid, { text });

    return {
      externalMessageId: sent?.key?.id ?? '',
      accepted: Boolean(sent?.key?.id),
      timestamp: new Date().toISOString(),
    };
  }

  async sendMediaMessage(
    senderId: string,
    to: string,
    media: MediaPayload,
  ): Promise<OutboundMessageResult> {
    const session = this.sessions.get(senderId);
    if (!session || !session.socket || session.status !== 'connected') {
      throw new Error(
        `Sender "${senderId}" is not connected (status: ${session?.status ?? 'disconnected'}).`,
      );
    }

    const jid = toWhatsAppJid(to);
    const mediaUpload = media.urlOrBuffer as any;

    let baileyMessage: any;
    switch (media.type) {
      case 'image': {
        baileyMessage = {
          image: mediaUpload,
          ...(media.caption ? { caption: media.caption } : {}),
          ...(media.mimetype ? { mimetype: media.mimetype } : {}),
          ...(media.fileName ? { fileName: media.fileName } : {}),
        };
        break;
      }
      case 'video': {
        baileyMessage = {
          video: mediaUpload,
          ...(media.caption ? { caption: media.caption } : {}),
          ...(media.mimetype ? { mimetype: media.mimetype } : {}),
          ...(media.fileName ? { fileName: media.fileName } : {}),
        };
        break;
      }
      case 'audio': {
        baileyMessage = {
          audio: mediaUpload,
          ...(media.mimetype ? { mimetype: media.mimetype } : {}),
          ptt: false,
        };
        break;
      }
      case 'document': {
        baileyMessage = {
          document: mediaUpload,
          ...(media.mimetype ? { mimetype: media.mimetype } : {}),
          ...(media.fileName ? { fileName: media.fileName } : {}),
          ...(media.caption ? { caption: media.caption } : {}),
        };
        break;
      }
      default: {
        throw new Error(`Unsupported media type: ${media.type}`);
      }
    }

    const sent = await session.socket.sendMessage(jid, baileyMessage);

    return {
      externalMessageId: sent?.key?.id ?? '',
      accepted: Boolean(sent?.key?.id),
      timestamp: new Date().toISOString(),
    };
  }

  private async startSocket(senderId: string): Promise<void> {
    const existing = this.sessions.get(senderId);
    if (existing?.reconnectTimer) {
      clearTimeout(existing.reconnectTimer);
    }

    const session: SenderSession = existing ?? {
      senderId,
      socket: null,
      status: 'disconnected',
      latestQr: null,
      isDisconnecting: false,
    };
    session.isDisconnecting = false;
    this.sessions.set(senderId, session);

    try {
      const { state, saveCreds } = await useDatabaseAuthState(
        this.options.authStore,
        senderId,
        this.options.masterKey,
      );

      let version: [number, number, number] | undefined = this.cachedVersion?.version;
      const versionAgeMs = this.cachedVersion ? Date.now() - this.cachedVersion.fetchedAt : Infinity;
      if (!version || versionAgeMs > 6 * 60 * 60 * 1000) {
        try {
          const latest = await Promise.race([
            fetchLatestBaileysVersion(),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error('version fetch timeout')), 2000),
            ),
          ]);
          version = latest.version;
          this.cachedVersion = { version, fetchedAt: Date.now() };
        } catch {
          // Fallback to bundled/cached version without delaying socket startup
        }
      }

      const sock = this.socketFactory({
        version,
        auth: {
          creds: state.creds,
          keys: makeCacheableSignalKeyStore(state.keys, this.logger),
        },
        logger: this.logger,
        printQRInTerminal: false,
        browser: ['Numa', 'Chrome', '1.0.0'],
        syncFullHistory: false,
      });

      session.socket = sock;

      sock.ev.on('creds.update', async () => {
        try {
          await saveCreds();
        } catch (err) {
          this.emitConnectionError(senderId, err);
        }
      });

      sock.ev.on('connection.update', async (update) => {
        try {
          const { connection, lastDisconnect, qr } = update;

          if (qr) {
            session.latestQr = qr;
            this.updateStatus(senderId, 'pairing_required', { qr });
          }

          if (connection === 'connecting') {
            this.updateStatus(senderId, 'pairing_in_progress');
          } else if (connection === 'open') {
            session.latestQr = null;
            const phone = sock.user?.id?.split(':')[0];
            session.phoneNumber = phone;
            this.updateStatus(senderId, 'connected', { phoneNumber: phone });
          } else if (connection === 'close') {
            session.socket = null;
            if (session.isDisconnecting) {
              this.updateStatus(senderId, 'disconnected');
              return;
            }

            const statusCode = (
              lastDisconnect?.error as { output?: { statusCode?: number } } | undefined
            )?.output?.statusCode;

            if (statusCode === DisconnectReason.loggedOut) {
              await this.options.authStore.deleteSession(senderId).catch(() => {});
              this.updateStatus(senderId, 'logged_out', {
                error: 'Session logged out from WhatsApp Linked Devices.',
              });
              return;
            }

            this.updateStatus(senderId, 'reconnecting', {
              error: lastDisconnect?.error?.message ?? 'Connection closed',
            });

            session.reconnectTimer = setTimeout(() => {
              void this.startSocket(senderId);
            }, 3000);
          }
        } catch (err) {
          this.emitConnectionError(senderId, err);
        }
      });

      sock.ev.on('contacts.upsert', (contacts) => {
        for (const c of contacts) {
          const name = c.name || c.verifiedName || c.notify;
          if (c.id && name) this.contactNameCache.set(c.id, name);
          const lid = (c as { lid?: string }).lid;
          if (lid && name) this.contactNameCache.set(lid, name);
          if (lid && c.id?.endsWith('@s.whatsapp.net')) {
            this.lidToPhoneCache.set(lid, `+${c.id.split('@')[0].split(':')[0]}`);
          }
        }
      });

      sock.ev.on('contacts.update', (contacts) => {
        for (const c of contacts) {
          const name = c.name || c.verifiedName || c.notify;
          if (c.id && name) this.contactNameCache.set(c.id, name);
          const lid = (c as { lid?: string }).lid;
          if (lid && name) this.contactNameCache.set(lid, name);
        }
      });

      sock.ev.on('groups.upsert', (groups) => {
        for (const g of groups) {
          if (g.id && g.subject) this.groupSubjectCache.set(g.id, g.subject);
        }
      });

      sock.ev.on('chats.upsert', (chats) => {
        for (const ch of chats) {
          if (ch.id?.endsWith('@g.us') && ch.name) {
            this.groupSubjectCache.set(ch.id, ch.name);
          } else if (ch.id && ch.name) {
            this.contactNameCache.set(ch.id, ch.name);
          }
        }
      });

      sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify' && type !== 'append' && type !== 'init') return;
        const tenMinutesAgoMs = Date.now() - 10 * 60 * 1000;

        for (const msg of messages) {
          try {
            if (msg.key.fromMe) continue;
            const remoteJid = msg.key.remoteJid ?? '';

            const isGroup = remoteJid.endsWith('@g.us');
            const isDirect =
              remoteJid.endsWith('@s.whatsapp.net') || remoteJid.endsWith('@lid');
            if (!isGroup && !isDirect) continue;

            const text = extractTextFromMessage(msg) ?? '[Media]';
            const media = extractMediaFromMessage(msg);

            const tsRaw = Number(msg.messageTimestamp ?? 0);
            const msgTimeMs = tsRaw > 0 ? tsRaw * 1000 : Date.now();
            if (type === 'append' && msgTimeMs < tenMinutesAgoMs) {
              continue;
            }

            const altJid = (msg.key as { remoteJidAlt?: string }).remoteJidAlt;
            const phoneJid = remoteJid.endsWith('@s.whatsapp.net')
              ? remoteJid
              : altJid?.endsWith('@s.whatsapp.net')
                ? altJid
                : undefined;
            const phoneNumber = phoneJid
              ? `+${phoneJid.split('@')[0].split(':')[0]}`
              : this.lidToPhoneCache.get(remoteJid);

            if (remoteJid.endsWith('@lid') && phoneNumber) {
              this.lidToPhoneCache.set(remoteJid, phoneNumber);
            }

            let chatName: string | undefined;
            let participantName: string | undefined;

            if (isGroup) {
              const cached = this.groupSubjectCache.get(remoteJid);
              if (cached) {
                chatName = cached;
              } else {
                try {
                  const meta = await sock.groupMetadata(remoteJid);
                  if (meta?.subject) {
                    this.groupSubjectCache.set(remoteJid, meta.subject);
                    chatName = meta.subject;
                  }
                } catch {
                  // Fallback if group metadata fetch fails
                }
              }
              const participantJid = msg.key.participant ?? '';
              participantName =
                (participantJid ? this.contactNameCache.get(participantJid) : undefined) ??
                msg.pushName ??
                undefined;
            } else {
              chatName =
                this.contactNameCache.get(remoteJid) ??
                (phoneJid ? this.contactNameCache.get(phoneJid) : undefined) ??
                msg.pushName ??
                undefined;
            }

            const messageType = media ? media.messageType : 'text';
            const event = {
              senderId,
              externalMessageId: msg.key.id ?? '',
              from: remoteJid,
              phoneNumber: isGroup ? undefined : phoneNumber,
              chatName,
              participantName,
              messageType,
              text,
              mediaType: media?.messageType ?? undefined,
              mediaUrl: media?.mediaUrl ?? undefined,
              mimeType: media?.mimeType ?? undefined,
              fileName: media?.fileName ?? undefined,
              caption: media?.caption ?? undefined,
              fileSize: media?.fileSize ?? undefined,
              receivedAt: new Date(msgTimeMs).toISOString(),
              raw: msg,
            };
            for (const handler of this.incomingHandlers) {
              await handler(event);
            }
          } catch (err) {
            this.logger.error(
              { err, msgId: msg.key.id, remoteJid: msg.key.remoteJid },
              'Failed to process inbound message',
            );
          }
        }
      });
    } catch (err) {
      this.emitConnectionError(senderId, err);
    }
  }

  private emitConnectionError(senderId: string, err: unknown): void {
    const message = err instanceof Error ? err.message : String(err);
    this.updateStatus(senderId, 'error', { error: message });
  }

  private updateStatus(
    senderId: string,
    status: ConnectionStatus,
    extra?: { qr?: string; phoneNumber?: string; error?: string },
  ): void {
    const session = this.sessions.get(senderId);
    if (session) {
      session.status = status;
    }

    const event = {
      senderId,
      status,
      qr: extra?.qr,
      phoneNumber: extra?.phoneNumber,
      error: extra?.error,
      timestamp: new Date().toISOString(),
    };

    for (const handler of this.connectionHandlers) {
      void Promise.resolve(handler(event)).catch(() => {
        // Isolate listener failures
      });
    }
  }
}
