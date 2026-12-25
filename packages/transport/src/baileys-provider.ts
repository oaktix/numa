import makeWASocket, {
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  type AnyMessageContent,
  type WASocket,
  type WAMessage,
} from 'baileys';
import pino from 'pino';
import type { ConnectionStatus, MessageType } from '@numa/shared';
import { type DatabaseAuthStore, useDatabaseAuthState } from './auth-store.js';
import type {
  ConnectionUpdateHandler,
  IncomingMessageHandler,
  MediaPayload,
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

/** Strips the device suffix: `123:4@lid` -> `123@lid`. */
function normalizeJid(jid: string): string {
  const [user, server] = jid.split('@');
  return `${user.split(':')[0]}@${server ?? ''}`;
}

function phoneFromJid(jid: string | null | undefined): string | undefined {
  if (!jid?.endsWith('@s.whatsapp.net')) return undefined;
  const digits = jid.split('@')[0].split(':')[0];
  return /^\d+$/.test(digits) ? `+${digits}` : undefined;
}

function lidFromJid(jid: string | null | undefined): string | undefined {
  return jid?.endsWith('@lid') ? normalizeJid(jid) : undefined;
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

function detectMediaMetadata(msg: WAMessage): {
  type: 'image' | 'video' | 'audio' | 'document';
  mimeType: string;
  fileName?: string;
  caption?: string;
  fileSize?: number;
} | null {
  const m = unwrapMessageContent(msg.message);
  if (!m) return null;

  if (m.imageMessage) {
    return {
      type: 'image',
      mimeType: m.imageMessage.mimetype || 'image/jpeg',
      caption: m.imageMessage.caption ?? undefined,
      fileSize: m.imageMessage.fileLength ? Number(m.imageMessage.fileLength) : undefined,
    };
  }
  if (m.videoMessage) {
    return {
      type: 'video',
      mimeType: m.videoMessage.mimetype || 'video/mp4',
      caption: m.videoMessage.caption ?? undefined,
      fileSize: m.videoMessage.fileLength ? Number(m.videoMessage.fileLength) : undefined,
    };
  }
  if (m.audioMessage) {
    return {
      type: 'audio',
      mimeType: m.audioMessage.mimetype || 'audio/ogg; codecs=opus',
      fileSize: m.audioMessage.fileLength ? Number(m.audioMessage.fileLength) : undefined,
    };
  }
  if (m.documentMessage) {
    return {
      type: 'document',
      mimeType: m.documentMessage.mimetype || 'application/octet-stream',
      fileName: m.documentMessage.fileName ?? 'document',
      caption: m.documentMessage.caption ?? undefined,
      fileSize: m.documentMessage.fileLength ? Number(m.documentMessage.fileLength) : undefined,
    };
  }
  if (m.stickerMessage) {
    return {
      type: 'image',
      mimeType: m.stickerMessage.mimetype || 'image/webp',
      fileName: 'sticker.webp',
      fileSize: m.stickerMessage.fileLength ? Number(m.stickerMessage.fileLength) : undefined,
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
    const mediaUpload =
      typeof media.urlOrBuffer === 'string' ? { url: media.urlOrBuffer } : media.urlOrBuffer;

    let baileyMessage: AnyMessageContent;
    switch (media.type) {
      case 'image': {
        baileyMessage = {
          image: mediaUpload,
          ...(media.caption ? { caption: media.caption } : {}),
          ...(media.mimetype ? { mimetype: media.mimetype } : {}),
        };
        break;
      }
      case 'video': {
        baileyMessage = {
          video: mediaUpload,
          ...(media.caption ? { caption: media.caption } : {}),
          ...(media.mimetype ? { mimetype: media.mimetype } : {}),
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
          mimetype: media.mimetype ?? 'application/octet-stream',
          fileName: media.fileName ?? 'document',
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
          const contactLid = lidFromJid(lid) ?? lidFromJid(c.id);
          const contactPhone =
            phoneFromJid(c.id) ?? phoneFromJid((c as { phoneNumber?: string }).phoneNumber);
          if (contactLid && contactPhone) this.lidToPhoneCache.set(contactLid, contactPhone);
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
        if (type !== 'notify' && type !== 'append') return;
        const tenMinutesAgoMs = Date.now() - 10 * 60 * 1000;

        for (const msg of messages) {
          try {
            const fromMe = Boolean(msg.key.fromMe);
            const remoteJid = msg.key.remoteJid ?? '';

            const isGroup = remoteJid.endsWith('@g.us');
            const isDirect =
              remoteJid.endsWith('@s.whatsapp.net') || remoteJid.endsWith('@lid');
            if (!isGroup && !isDirect) continue;

            const text = extractTextFromMessage(msg);
            const mediaMeta = detectMediaMetadata(msg);
            if (!text && !mediaMeta) continue;

            const tsRaw = Number(msg.messageTimestamp ?? 0);
            const msgTimeMs = tsRaw > 0 ? tsRaw * 1000 : Date.now();
            if (type === 'append' && msgTimeMs < tenMinutesAgoMs) {
              continue;
            }

            const { phoneNumber, lid } = await this.resolveIdentity(sock, msg, isGroup);
            const phoneJid = phoneNumber ? toWhatsAppJid(phoneNumber) : undefined;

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
              participantName = fromMe
                ? undefined
                : ((participantJid ? this.contactNameCache.get(participantJid) : undefined) ??
                  msg.pushName ??
                  undefined);
            } else {
              // For fromMe (sent from phone), msg.pushName is the sender's own name — only use cached recipient name
              chatName =
                this.contactNameCache.get(remoteJid) ??
                (phoneJid ? this.contactNameCache.get(phoneJid) : undefined) ??
                (fromMe ? undefined : (msg.pushName ?? undefined));
            }

            let downloadedMedia:
              | {
                  type: 'image' | 'video' | 'audio' | 'document';
                  mimeType: string;
                  fileName?: string;
                  caption?: string;
                  fileSize?: number;
                  buffer: Buffer;
                }
              | undefined;

            if (mediaMeta) {
              try {
                const buf = await downloadMediaMessage(
                  msg,
                  'buffer',
                  {},
                  { logger: this.logger, reuploadRequest: sock.updateMediaMessage },
                );
                if (Buffer.isBuffer(buf) && buf.length > 0) {
                  downloadedMedia = {
                    ...mediaMeta,
                    fileSize: buf.length,
                    buffer: buf,
                  };
                }
              } catch (dlErr) {
                this.logger.warn(
                  { err: dlErr, msgId: msg.key.id, remoteJid },
                  'Failed to download inbound WhatsApp media',
                );
              }
            }

            const messageType: MessageType = mediaMeta ? mediaMeta.type : 'text';
            const event = {
              senderId,
              externalMessageId: msg.key.id ?? '',
              fromMe,
              from: remoteJid,
              isGroup,
              phoneNumber,
              lid,
              chatName,
              participantName,
              messageType,
              text: text ?? mediaMeta?.caption ?? '[Media]',
              media: downloadedMedia,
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

  /**
   * Finds the phone number and privacy ID (LID) of the other person: the contact in a direct chat,
   * or the author of an inbound group message.
   */
  private async resolveIdentity(
    sock: WASocket,
    msg: WAMessage,
    isGroup: boolean,
  ): Promise<{ phoneNumber?: string; lid?: string }> {
    const fromMe = Boolean(msg.key.fromMe);
    // The author of our own group message is the linked line, not another person.
    if (isGroup && fromMe) return {};

    const jid = isGroup ? msg.key.participant : msg.key.remoteJid;
    const altJid = isGroup ? msg.key.participantAlt : msg.key.remoteJidAlt;
    const ownPhone = phoneFromJid(sock.user?.id);
    const ownLid = lidFromJid(sock.user?.lid);

    // On messages sent from the linked phone, Baileys fills the alt JID from the *sender*, so it
    // can be our own identity rather than the contact's. Never attribute that to the contact.
    const notOwnPhone = (phone: string | undefined) => (phone === ownPhone ? undefined : phone);
    const altLid = lidFromJid(altJid);
    const usableAltLid = altLid === ownLid || (fromMe && !ownLid) ? undefined : altLid;

    const lid = lidFromJid(jid) ?? usableAltLid;
    const directPhone = phoneFromJid(jid);
    let phoneNumber =
      (fromMe ? directPhone : notOwnPhone(directPhone)) ?? notOwnPhone(phoneFromJid(altJid));

    if (!phoneNumber && lid) {
      phoneNumber = notOwnPhone(this.lidToPhoneCache.get(lid));
    }
    if (!phoneNumber && lid) {
      try {
        const mapped = await sock.signalRepository.lidMapping.getPNForLID(lid);
        phoneNumber = notOwnPhone(phoneFromJid(mapped));
      } catch (err) {
        this.logger.warn({ err, msgId: msg.key.id }, 'LID to phone number lookup failed');
      }
    }

    if (lid && phoneNumber) this.lidToPhoneCache.set(lid, phoneNumber);
    return { phoneNumber, lid };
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
