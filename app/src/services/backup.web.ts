// Website: everything is kept only in this browser, so a backup file is the way to keep it safe or move it to a
// new phone. The file is made and read in the browser; nothing is uploaded.
import { backupFileName, MovePackage } from '@/domain/move';
import { allPhotos } from './photos';
import { savedRaw, pickMovingFile } from './move';
import { update } from '@/state/store';

export const backupFiles = true;

export async function saveBackup(): Promise<void> {
  const now = new Date();
  update((s) => ({ ...s, lastBackupAt: now.toISOString() }));
  const pack: MovePackage = { kind: 'expense-app-backup', version: 1, state: savedRaw() ?? '', photos: await allPhotos(), at: now.toISOString() };
  const url = URL.createObjectURL(new Blob([JSON.stringify(pack)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = backupFileName(now); document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export const pickBackup = pickMovingFile;
