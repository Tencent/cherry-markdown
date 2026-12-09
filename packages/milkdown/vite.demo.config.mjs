import react from '@vitejs/plugin-react';
import { createReadStream, realpathSync } from 'node:fs';
import { cp, mkdir, stat } from 'node:fs/promises';
import { dirname, extname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const packageRoot = dirname(fileURLToPath(import.meta.url));
const workspaceRoot = resolve(packageRoot, '../..');
const examplesRoot = resolve(packageRoot, 'examples');
const sharedExamplesRoot = resolve(workspaceRoot, 'examples');
const linkedNodeModules = realpathSync(resolve(workspaceRoot, 'node_modules'));

const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.xml': 'application/xml; charset=utf-8',
};

function sharedDemoAssets() {
  return {
    name: 'cherry-milkdown-shared-demo-assets',
    async writeBundle({ dir }) {
      if (!dir) throw new Error('The demo requires a build output directory.');
      await cp(resolve(sharedExamplesRoot, 'assets'), resolve(dir, 'assets'), { recursive: true });
      await mkdir(resolve(dir, 'images'), { recursive: true });
      await cp(resolve(sharedExamplesRoot, 'assets/images/demo-dog.png'), resolve(dir, 'images/demo-dog.png'));
      await cp(resolve(sharedExamplesRoot, 'assets/images/demo.mp4'), resolve(dir, '视频链接地址'));
      await cp(resolve(sharedExamplesRoot, 'drawio_demo.html'), resolve(dir, 'drawio_demo.html'));
    },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
        let file;
        if (pathname.startsWith('/assets/')) {
          file = resolve(sharedExamplesRoot, `.${pathname}`);
        } else if (pathname === '/images/demo-dog.png') {
          file = resolve(sharedExamplesRoot, 'assets/images/demo-dog.png');
        } else if (pathname === '/视频链接地址') {
          file = resolve(sharedExamplesRoot, 'assets/images/demo.mp4');
        } else if (pathname === '/drawio_demo.html') {
          file = resolve(sharedExamplesRoot, 'drawio_demo.html');
        } else {
          next();
          return;
        }

        if (relative(sharedExamplesRoot, file).startsWith('..')) {
          next();
          return;
        }
        try {
          if (!(await stat(file)).isFile()) {
            next();
            return;
          }
          response.statusCode = 200;
          response.setHeader('Content-Type', contentTypes[extname(file).toLowerCase()] ?? 'application/octet-stream');
          createReadStream(file).pipe(response);
        } catch {
          next();
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  root: examplesRoot,
  base: './',
  server: {
    fs: {
      // The workspace demo links dependencies from the shared node_modules
      // store; allow Vite to serve their runtime assets (MathLive fonts).
      allow: [workspaceRoot, linkedNodeModules],
    },
  },
  plugins: [react(), sharedDemoAssets()],
  build: {
    outDir: resolve(packageRoot, 'preview'),
    emptyOutDir: true,
    rolldownOptions: {
      input: {
        index: resolve(examplesRoot, 'index.html'),
        ...(mode === 'test' ? { test: resolve(examplesRoot, 'test.html') } : {}),
      },
    },
  },
}));
