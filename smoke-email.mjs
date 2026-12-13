// QA del Email Worker de hola@grovibe.io: reenvía a los dos buzones, no pierde el correo
// si falla uno y solo rechaza cuando no puede entregar a nadie.
import assert from 'node:assert/strict';
import worker, { DESTINOS } from './email/worker.mjs';

const out = console.log.bind(console);
console.error = () => {}; console.log = () => {}; // silencia los logs del Worker durante la prueba

function mensaje(fallan = []) {
  return {
    from: 'cliente@example.com', reenviados: [], rechazo: null,
    async forward(to) { if (fallan.includes(to)) throw new Error('destino no verificado'); this.reenviados.push(to); },
    setReject(motivo) { this.rechazo = motivo; },
  };
}

assert.deepEqual(DESTINOS, ['alfredo.duarte.grovibe@gmail.com', 'alba.garcia.grovibe@gmail.com']);

let m = mensaje();
await worker.email(m);
assert.deepEqual(m.reenviados, DESTINOS, 'debe reenviar a los dos buzones');
assert.equal(m.rechazo, null);

m = mensaje([DESTINOS[1]]);
await worker.email(m);
assert.deepEqual(m.reenviados, [DESTINOS[0]], 'si falla uno, entrega al otro');
assert.equal(m.rechazo, null, 'no debe rechazar si al menos uno recibió el correo');

m = mensaje(DESTINOS);
await worker.email(m);
assert.deepEqual(m.reenviados, []);
assert.ok(m.rechazo, 'si no se entrega a nadie, debe rechazar para que el remitente lo sepa');

out('OK: hola@grovibe.io reenvía a Alfredo y Alba, tolera un destino caído y rechaza solo si no entrega a nadie.');
