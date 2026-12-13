import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';

/** Minimal stand-in for MAGMA Open API v2 plus a webhook receiver. */
export const fake = {
  loginCount: 0,
  recommendation: 'Masyarakat agar tidak memasuki wilayah radius 3 km dari pusat erupsi.',
  level: 2,
  webhooks: [] as Array<Record<string, any>>,
};

// Zone per post latitude, matching the public geohazard answers for Marapi
const KRB_BY_LAT: Record<string, number> = { '-0.3480': 1, '-0.3600': 2, '-0.3680': 3, '-0.3780': 3 };

export function startFakeMagma(): Promise<{ url: string; server: Server }> {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://fake');
    const send = (body: unknown) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(body));
    };

    if (url.pathname === '/api/login/stakeholder') {
      fake.loginCount += 1;
      return send({ token: 'fake-token', expired_at: '2099-01-01 00:00:00' });
    }
    if (url.pathname === '/api/v2/volcano/var') {
      return send([
        {
          gunung_api: { code: 'MAR', nama: 'Gunung Marapi', status: fake.level, koordinat: { latitude: -0.381, longitude: 100.473 } },
          laporan_terakhir: { noticenumber: '202612131200', tanggal: '2026-12-13', rekomendasi: fake.recommendation },
        },
        // A report without a recommendation must be ignored, never filled in
        { gunung_api: { code: 'RIN', nama: 'Gunung Rinjani', status: 1 }, laporan_terakhir: { tanggal: '2026-12-13' } },
      ]);
    }
    if (url.pathname === '/api/v2/volcano/visual') return send({ data: { data: [] } });
    if (url.pathname === '/api/public/geohazard/my-location') {
      const indga = KRB_BY_LAT[url.searchParams.get('lat') ?? ''];
      return send({ data: { volcano: indga ? { indga, namobj: 'Gunung Marapi' } : null } });
    }
    if (url.pathname === '/webhook') {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        fake.webhooks.push(JSON.parse(raw));
        send({ received: true });
      });
      return;
    }
    res.statusCode = 404;
    send({});
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server });
    });
  });
}
