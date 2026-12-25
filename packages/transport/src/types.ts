import type { ConnectionStatus, MessageType } from '@numa/shared';

export interface PairingChallenge {
  senderId: string;
  method: 'qr' | 'pairing_code';
  value: string;
  expiresAt?: string;
}

export interface OutboundMessageResult {
  externalMessageId: string;
  accepted: boolean;
  timestamp: string;
}

export interface IncomingMessageEvent {
  senderId: string;
  externalMessageId: string;
  fromMe?: boolean;
  /** Raw WhatsApp chat JID (`...@s.whatsapp.net`, `...@lid` or `...@g.us`). */
  from: string;
  isGroup: boolean;
  /**
   * E.164 number of the other person: the contact in a direct chat, or the author of an inbound
   * group message. Undefined when WhatsApp does not reveal it. Never the linked line's own number
   * on inbound messages.
   */
  phoneNumber?: string;
  /** Privacy ID (`...@lid`) of the same person as `phoneNumber`, when known. */
  lid?: string;
  chatName?: string;
  participantName?: string;
  messageType: MessageType;
  text?: string;
  media?: {
    type: 'image' | 'video' | 'audio' | 'document';
    mimeType: string;
    fileName?: string;
    caption?: string;
    fileSize?: number;
    buffer: Buffer;
  };
  receivedAt: string;
  raw?: unknown;
}

export interface ConnectionUpdateEvent {
  senderId: string;
  status: ConnectionStatus;
  phoneNumber?: string;
  error?: string;
  qr?: string;
  timestamp: string;
}

export interface MediaPayload {
  type: 'image' | 'document' | 'video' | 'audio';
  urlOrBuffer: string | Buffer;
  mimetype?: string;
  caption?: string;
  fileName?: string;
}

export type IncomingMessageHandler = (event: IncomingMessageEvent) => void | Promise<void>;
export type ConnectionUpdateHandler = (event: ConnectionUpdateEvent) => void | Promise<void>;

export interface WhatsAppProvider {
  createSession(senderId: string): Promise<void>;
  restoreSession(senderId: string): Promise<void>;
  disconnectSession(senderId: string): Promise<void>;
  getConnectionStatus(senderId: string): ConnectionStatus;
  sendTextMessage(senderId: string, to: string, text: string): Promise<OutboundMessageResult>;
  sendMediaMessage(senderId: string, to: string, media: MediaPayload): Promise<OutboundMessageResult>;
  getPairingChallenge(senderId: string, phoneNumber?: string): Promise<PairingChallenge | null>;
  onIncomingMessage(handler: IncomingMessageHandler): void;
  onConnectionUpdate(handler: ConnectionUpdateHandler): void;
}
