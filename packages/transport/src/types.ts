import type { ConnectionStatus } from '@numa/shared';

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

export type MessageType =
  | 'text'
  | 'image'
  | 'video'
  | 'audio'
  | 'document'
  | 'sticker'
  | 'location'
  | 'contact'
  | 'unknown';

export interface IncomingMessageEvent {
  senderId: string;
  externalMessageId: string;
  from: string;
  phoneNumber?: string;
  chatName?: string;
  participantName?: string;
  messageType: MessageType;
  text?: string;
  mediaType?: MessageType;
  mediaUrl?: string;
  mimeType?: string;
  fileName?: string;
  caption?: string;
  fileSize?: number;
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
