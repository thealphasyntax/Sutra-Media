import os from 'node:os';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function lanDiscoveryPlugin(): Plugin {
  return {
    name: 'sutra-lan-discovery',
    configureServer(server) {
      server.middlewares.use('/__sutra_lan', (req, res) => {
        const nets = os.networkInterfaces();
        const ips: string[] = [];

        for (const ifaces of Object.values(nets)) {
          for (const iface of ifaces || []) {
            if (iface.family === 'IPv4' && !iface.internal && iface.address) {
              ips.push(iface.address);
            }
          }
        }

        // Prioritize common home/office Wi-Fi LAN ranges (192.168.x.x, 10.x.x.x) over virtual adapters
        ips.sort((a, b) => {
          const score = (ip: string) =>
            ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2;
          return score(a) - score(b);
        });

        const hostHeader = req.headers.host || '';
        const portMatch = hostHeader.match(/:(\d+)$/);
        const port = portMatch ? portMatch[1] : String(server.config.server.port || 5173);

        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            ips,
            origins: ips.map((ip) => `http://${ip}:${port}`),
          })
        );
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), lanDiscoveryPlugin()],
  server: {
    host: true,
  },
});
