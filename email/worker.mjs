// Email Worker de hola@grovibe.io (GRO-26).
// Cloudflare Email Routing solo reenvía cada dirección a un destino; este Worker reenvía
// cada correo que llega a hola@grovibe.io a los dos buzones del equipo.
// Si un destino falla (por ejemplo, aún no está verificado en Email Routing), se entrega
// al otro igualmente. Solo se rechaza el correo si no se pudo entregar a nadie.

export const DESTINOS = [
  'alfredo.duarte.grovibe@gmail.com',
  'alba.garcia.grovibe@gmail.com',
];

export default {
  async email(message) {
    let entregados = 0;
    for (const destino of DESTINOS) {
      try {
        await message.forward(destino);
        entregados++;
      } catch (error) {
        console.error(`hola@grovibe.io: no se pudo reenviar a ${destino}: ${error?.message || error}`);
      }
    }
    if (entregados === 0) message.setReject('No se ha podido entregar el mensaje. Inténtalo más tarde.');
    console.log(`hola@grovibe.io: mensaje de ${message.from} reenviado a ${entregados}/${DESTINOS.length} destinos`);
  },
};
