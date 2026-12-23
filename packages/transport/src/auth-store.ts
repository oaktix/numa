import type { SupabaseClient } from '@supabase/supabase-js';
import {
  BufferJSON,
  initAuthCreds,
  type AuthenticationCreds,
  type AuthenticationState,
  type SignalDataTypeMap,
} from 'baileys';
import { decryptString, encryptString } from '@numa/database';

export interface DatabaseAuthStore {
  getCredentials(senderId: string): Promise<string | null>;
  saveCredentials(senderId: string, encryptedCredentials: string, version: number): Promise<void>;
  getSignalKeys(
    senderId: string,
    keyType: string,
    keyIds: string[],
  ): Promise<Record<string, string>>;
  setSignalKeys(
    senderId: string,
    entries: Array<{ keyType: string; keyId: string; encryptedValue: string | null }>,
  ): Promise<void>;
  listPersistedSenderIds(): Promise<string[]>;
  deleteSession(senderId: string): Promise<void>;
}

export class SupabaseAuthStore implements DatabaseAuthStore {
  constructor(private readonly client: SupabaseClient) {}

  async getCredentials(senderId: string): Promise<string | null> {
    const { data, error } = await this.client
      .from('wa_session_credentials')
      .select('encrypted_credentials')
      .eq('sender_id', senderId)
      .maybeSingle();
    if (error) throw error;
    return data?.encrypted_credentials ?? null;
  }

  async saveCredentials(
    senderId: string,
    encryptedCredentials: string,
    version: number,
  ): Promise<void> {
    const { error } = await this.client.from('wa_session_credentials').upsert(
      {
        sender_id: senderId,
        encrypted_credentials: encryptedCredentials,
        encryption_version: version,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'sender_id' },
    );
    if (error) throw error;
  }

  async getSignalKeys(
    senderId: string,
    keyType: string,
    keyIds: string[],
  ): Promise<Record<string, string>> {
    if (keyIds.length === 0) return {};
    const { data, error } = await this.client
      .from('wa_signal_keys')
      .select('key_id, encrypted_value')
      .eq('sender_id', senderId)
      .eq('key_type', keyType)
      .in('key_id', keyIds);
    if (error) throw error;
    const result: Record<string, string> = {};
    for (const row of data ?? []) {
      result[row.key_id] = row.encrypted_value;
    }
    return result;
  }

  async setSignalKeys(
    senderId: string,
    entries: Array<{ keyType: string; keyId: string; encryptedValue: string | null }>,
  ): Promise<void> {
    const now = new Date().toISOString();
    const toUpsert: Array<{
      sender_id: string;
      key_type: string;
      key_id: string;
      encrypted_value: string;
      updated_at: string;
    }> = [];
    const toDelete: Array<{ keyType: string; keyId: string }> = [];

    for (const entry of entries) {
      if (entry.encryptedValue === null) {
        toDelete.push({ keyType: entry.keyType, keyId: entry.keyId });
      } else {
        toUpsert.push({
          sender_id: senderId,
          key_type: entry.keyType,
          key_id: entry.keyId,
          encrypted_value: entry.encryptedValue,
          updated_at: now,
        });
      }
    }

    if (toUpsert.length > 0) {
      const { error } = await this.client
        .from('wa_signal_keys')
        .upsert(toUpsert, { onConflict: 'sender_id,key_type,key_id' });
      if (error) throw error;
    }

    for (const item of toDelete) {
      const { error } = await this.client
        .from('wa_signal_keys')
        .delete()
        .eq('sender_id', senderId)
        .eq('key_type', item.keyType)
        .eq('key_id', item.keyId);
      if (error) throw error;
    }
  }

  async listPersistedSenderIds(): Promise<string[]> {
    const { data, error } = await this.client
      .from('wa_session_credentials')
      .select('sender_id')
      .order('updated_at', { ascending: true });
    if (error) throw error;
    return (data ?? []).map((r) => r.sender_id);
  }

  async deleteSession(senderId: string): Promise<void> {
    await this.client.from('wa_signal_keys').delete().eq('sender_id', senderId);
    await this.client.from('wa_session_credentials').delete().eq('sender_id', senderId);
  }
}

export async function useDatabaseAuthState(
  store: DatabaseAuthStore,
  senderId: string,
  masterKey: Buffer,
): Promise<{
  state: AuthenticationState;
  saveCreds: () => Promise<void>;
}> {
  const existingCiphertext = await store.getCredentials(senderId);
  let creds: AuthenticationCreds;

  if (existingCiphertext) {
    const json = decryptString(existingCiphertext, masterKey);
    creds = JSON.parse(json, BufferJSON.reviver) as AuthenticationCreds;
  } else {
    creds = initAuthCreds();
  }

  const saveCreds = async (): Promise<void> => {
    const json = JSON.stringify(creds, BufferJSON.replacer);
    const { ciphertext, version } = encryptString(json, masterKey);
    await store.saveCredentials(senderId, ciphertext, version);
  };

  const state: AuthenticationState = {
    creds,
    keys: {
      get: async <T extends keyof SignalDataTypeMap>(
        type: T,
        ids: string[],
      ): Promise<{ [id: string]: SignalDataTypeMap[T] }> => {
        const encryptedMap = await store.getSignalKeys(senderId, type, ids);
        const result: { [id: string]: SignalDataTypeMap[T] } = {};
        for (const id of ids) {
          const ciphertext = encryptedMap[id];
          if (!ciphertext) continue;
          const json = decryptString(ciphertext, masterKey);
          result[id] = JSON.parse(json, BufferJSON.reviver) as SignalDataTypeMap[T];
        }
        return result;
      },
      set: async (data): Promise<void> => {
        const entries: Array<{
          keyType: string;
          keyId: string;
          encryptedValue: string | null;
        }> = [];
        for (const [category, map] of Object.entries(data)) {
          if (!map) continue;
          for (const [id, value] of Object.entries(map)) {
            if (value === null || value === undefined) {
              entries.push({ keyType: category, keyId: id, encryptedValue: null });
            } else {
              const json = JSON.stringify(value, BufferJSON.replacer);
              const { ciphertext } = encryptString(json, masterKey);
              entries.push({ keyType: category, keyId: id, encryptedValue: ciphertext });
            }
          }
        }
        if (entries.length > 0) {
          await store.setSignalKeys(senderId, entries);
        }
      },
    },
  };

  return { state, saveCreds };
}
