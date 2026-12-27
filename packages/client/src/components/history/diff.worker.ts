import { diffLines } from '../../utils/diffLines';

self.onmessage = ({ data }: MessageEvent<[string, string]>) => {
  self.postMessage(diffLines(...data));
};
