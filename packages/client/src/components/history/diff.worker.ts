import { compareDocument } from '@/services/review';

self.onmessage = ({ data }: MessageEvent<[string, string, boolean]>) => {
  self.postMessage(compareDocument(...data));
};
