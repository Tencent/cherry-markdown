import { useImageBedStore, type ImageBedProvider } from '../../store';
import { uploadAsBase64 } from './base64';
import { uploadViaPicgo } from './picgo';
import { uploadViaCustom } from './custom';

/**
 * Get current image bed provider synchronously from pinia store; returns 'none' on failure.
 */
export function getCurrentProvider(): ImageBedProvider {
  try {
    return useImageBedStore().provider;
  } catch {
    return 'none';
  }
}

/**
 * Core: upload a single file according to the current image bed settings.
 * Returns the final URL (either remote URL or base64 data-URL for fallback).
 */
export async function uploadImageFile(file: File): Promise<string> {
  let store: ReturnType<typeof useImageBedStore>;
  try {
    store = useImageBedStore();
  } catch {
    return uploadAsBase64(file);
  }
  switch (store.provider) {
    case 'picgo':
      return uploadViaPicgo(file, store.picgo.url);
    case 'custom':
      return uploadViaCustom(file, store.custom);
    case 'none':
    default:
      return uploadAsBase64(file);
  }
}
