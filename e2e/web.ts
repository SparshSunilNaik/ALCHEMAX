// The normal server with a made-up internet behind it. Browser tests use it, so that they never depend on a real site.
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { Engine } from '../src/server/engine.ts';
import { seed, startApp } from '../src/server/http.ts';
import { Desk } from '../src/server/research/desk.ts';
import type { Site } from '../src/server/research/providers.ts';

const spec = (rows: [string, string][]) => `<table>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`;
const page = (title: string, brand: string, body: string, mpn = '') => `<html><head><title>${title}</title><script type="application/ld+json">${JSON.stringify({ '@type': 'Product', name: title, brand: { name: brand }, mpn })}</script></head><body><h1>${title}</h1>${body}</body></html>`;
export const PI3 = page('Raspberry Pi 3 Model B', 'Raspberry Pi', `<h2>Specification</h2><ul><li>Quad Core 1.2GHz Broadcom BCM2837 64bit CPU</li><li>1GB RAM</li><li>100 Base Ethernet</li><li>40-pin extended GPIO</li><li>4 USB 2 ports</li><li>Full size HDMI</li><li>CSI camera port for connecting a Raspberry Pi camera</li><li>DSI display port for connecting a Raspberry Pi touchscreen display</li><li>Micro SD port for loading your operating system and storing data</li><li>Upgraded switched Micro USB power source up to 2.5A</li></ul><script>document.title='run'</script>`);
const DOCS = `<html><head><title>Computer hardware</title></head><body><h1>Power supply</h1><p>All models require a 5.1V supply, but the current required generally increases according to model.</p><h2>Typical power requirements</h2><table><tr><th>Product</th><th>Recommended PSU current capacity</th><th>Maximum total USB peripheral current draw</th><th>Typical bare-board active current consumption</th></tr><tr><td>Raspberry Pi 3 Model B</td><td>2.5A</td><td>1.2A</td><td>400mA</td></tr><tr><td>Raspberry Pi 5</td><td>5.0A</td><td>1.6A</td><td>800mA</td></tr></table></body></html>`;
let volts = '3.3V'; let down = false; const text = (s: string) => ({ type: 'text/xml', body: s });
const web: Record<string, () => { type?: string; body?: string; status?: number }> = {
  'https://www.raspberrypi.com/products/': () => ({ body: '<a href="/products/raspberry-pi-3-model-b/">Raspberry Pi 3 Model B</a><a href="/products/raspberry-pi-3-model-b-plus/">Raspberry Pi 3 Model B+</a><a href="/products/raspberry-pi-3-model-a-plus/">Raspberry Pi 3 Model A+</a>' }),
  'https://www.raspberrypi.com/products/raspberry-pi-3-model-b/': () => ({ body: PI3 }), 'https://www.raspberrypi.com/documentation/computers/raspberry-pi.html': () => ({ body: DOCS }),
  'https://www.sunon.com/sitemap.xml': () => text('<urlset><url><loc>https://www.sunon.com/products/acme-klimax-42-sensor</loc></url></urlset>'),
  'https://www.sunon.com/products/acme-klimax-42-sensor': () => ({ body: page('Klimax 42 sensor', 'Sunon', `<h2>Specification</h2>${spec([['Operating voltage', volts], ['Operating current', '3mA'], ['Dimensions', '20 x 15 x 3 mm'], ['Interface', 'I2C']])}`, 'KX-42') }),
  'https://api2.marginalia-search.com/search?query=klimax%2042&count=20': () => ({ status: 429 }),
};
const sites: Site[] = [{ id: 'raspberrypi', name: 'Raspberry Pi', origin: 'maker', hosts: ['raspberrypi.com'], lists: ['https://www.raspberrypi.com/products/'], want: /\/products\/[^/]+\/$/ }, { id: 'acme', name: 'Acme', origin: 'maker', hosts: ['sunon.com'], maps: ['https://www.sunon.com/sitemap.xml'], want: /\/products\// }];
/* These tests research a board that the library does not have. Since 1.9.0-dev.3 it has the Raspberry Pi 3, so here the three records are left out. */
const dataDir = process.env.ALCHEMAX_DATA!; const catalogDir = join(dataDir, 'library-of-this-test'); cpSync(join(import.meta.dirname, '..', 'catalog'), catalogDir, { recursive: true }); const boards = join(catalogDir, 'boards.json'); writeFileSync(boards, JSON.stringify((JSON.parse(readFileSync(boards, 'utf8')) as { id: string }[]).filter((x) => !x.id.startsWith('raspberry-pi-3-')))); const engine = new Engine(dataDir, { catalogDir }); seed(engine);
const desk = new Desk(engine, dataDir, { sites, gapMs: 0, resolve: async () => [{ address: '93.184.216.34', family: 4 }], transport: async (url) => { if (url.searchParams.get('volts')) volts = url.searchParams.get('volts')!; if (url.searchParams.get('down')) down = true; const r = down ? { status: 503 } : web[url.href]?.() ?? { status: 404 }; const b = Buffer.from(r.body ?? ''); return { status: r.status ?? 200, headers: { 'content-type': r.type ?? 'text/html' }, body: Readable.from(b.length ? [b] : []), close: () => undefined }; } });
const app = await startApp({ port: Number(process.env.ALCHEMAX_PORT ?? 0), engine, dataDir, desk }); console.log(`${app.url()}/open?key=${app.token}`);
const stop = async () => { await app.close(); engine.close(); process.exit(0); }; process.on('SIGTERM', stop); process.on('SIGINT', stop);
