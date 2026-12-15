// Phone app: receipt photos for approval come with the app store build.
import { Claim } from '@/domain/work';

export async function approvalPhotos(_c: Claim): Promise<{ line: number; dataUrl: string }[]> { return []; }
