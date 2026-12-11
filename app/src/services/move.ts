// Phone app: data is kept in the app itself, so there is no web address to move from.
export const onOldAddress = () => false;
export const alreadyMoved = () => false;
export const savedRaw = (): string | null => null;
export const goToNewHome = () => undefined;
export async function sendToNewHome(): Promise<'moved' | 'blocked' | 'timeout'> { return 'blocked'; }
export async function saveMovingFile(): Promise<void> { /* website only */ }
export function receiveFromOldHome(_onPack: (p: unknown, reply: () => void) => void): () => void { return () => undefined; }
export const openedByOldHome = () => false;
export async function pickMovingFile(): Promise<unknown> { return null; }
