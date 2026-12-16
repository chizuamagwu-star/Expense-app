import Storage from 'expo-sqlite/kv-store';

/** Phone storage: a small SQLite key-value table on the device. */
export const storage = {
  get: (key: string) => Storage.getItemSync(key),
  set: (key: string, value: string) => Storage.setItemSync(key, value),
};
