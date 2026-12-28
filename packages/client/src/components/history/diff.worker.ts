import { compareDocument } from '@/services/review';

self.onmessage = ({ data }: MessageEvent<[string, string]>) => {
  self.postMessage(compareDocument(...data));
};
