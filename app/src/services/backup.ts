// Phone app: backups come with the app store build (iCloud/Google Drive); the website saves a backup file now.
export const backupFiles = false;
export async function saveBackup(): Promise<void> { /* website only */ }
export function pickBackup(): Promise<unknown> { return Promise.resolve(null); }
