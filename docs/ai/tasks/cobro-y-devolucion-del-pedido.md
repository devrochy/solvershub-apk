# Cobrar, cancelar y devolver un pedido (HU-MOS-02 y HU-MOS-03)

Rama `feat/hu-mos-pantallas`. Depende de agent-core#1225 y agent-core#1227; mismas reglas y textos que el panel (solvershub-panel#491).

## Qué hace
- **Registrar pago:** efectivo con su cambio, o datáfono y transferencia con su referencia. Reemplaza «Marcar como pagado» en una transferencia pendiente sin comprobante.
- **Cancelar:** pide el motivo y avisa de la factura y del dinero por devolver. Un pedido entregado ya no se cancela ni se vence.
- **Devolver productos:** unidades por producto, sin pasar de las que quedan, con la historia en el pedido.

## Decisiones
- Los formularios ocupan la hoja del pedido en lugar de abrir otra encima.
- Las tres acciones exigen conexión y el detalle al día. Cancelar antes quedaba en cola: sin motivo ni avisos ya no sirve.
- Cada envío lleva `Idempotency-Key`: se repite si no cambia lo que se envía y se suelta cuando el servidor confirma.
- `schema.d.ts` sale del OpenAPI de la rama de agent-core#1227; al mezclarse ese PR, `npm run api:types` no debe dar diferencias.

## Verificación
- Lint, tipos, fronteras y pruebas en verde.
- Visto en una página web temporal, tamaño de celular, con datos de ejemplo: cobro en efectivo, cancelación y devolución.
- **Pendiente:** teléfono real (sobre todo el teclado sobre los botones) y servidor real, en la ronda manual de test.
