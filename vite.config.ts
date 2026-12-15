import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

import type { Plugin } from 'vite';

function clientIpPlugin(): Plugin {
  return {
    name: 'onbit-client-ip',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const address = req.socket.remoteAddress;
        if (address) {
          // 개발 서버의 소켓 주소를 이후 요청 처리가 읽도록 헤더에 남긴다.
          // eslint-disable-next-line no-param-reassign -- Node 요청 헤더는 이 미들웨어에서만 채운다.
          req.headers['x-real-ip'] = address;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [clientIpPlugin(), tailwindcss(), reactRouter()],
  resolve: {
    tsconfigPaths: true,
  },
  server: {
    host: true,
  },
});
