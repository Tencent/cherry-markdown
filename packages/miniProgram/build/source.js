import { resolve } from 'node:path';
import { cherrySource } from '../../cherry-markdown/build/shared/source.js';

export const miniProgramSource = cherrySource({
  '@/Sanitizer': resolve(import.meta.dirname, '../src/shared/Sanitizer.miniProgram.js'),
});
