// Freien TCP-Port vom Betriebssystem holen (für Tests, die einen eigenen Server starten).
// Zufällige Ports aus festen Bereichen stießen gelegentlich mit anderen Testdateien (die parallel laufen)
// oder mit belegten Ports der Maschine zusammen.
import net from 'node:net';

export function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '0.0.0.0', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}
