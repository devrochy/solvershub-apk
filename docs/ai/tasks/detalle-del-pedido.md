# Detalle del pedido en Ventas

## Problema

En Ventas › Pedidos, tocar un pedido abría un `Alert` para cambiar su estado: no se veía qué se vendió, a dónde va ni cómo se paga. Android muestra tres botones como máximo, así que con tres estados posibles desaparecía «Cancelar» y había que elegir uno.

## Alcance

- `PedidoDetalleSheet`: un solo detalle para todos los orígenes. Absorbe la confirmación de la tienda (`PedidoPorConfirmarModal`).
- `PagoDelPedido`: comprobantes de transferencia y pagos en revisión, con las mismas reglas que el panel (`lib/pago-por-resolver.ts`, `lib/comprobantes.ts`).
- `pedido.ts`: textos y transiciones, iguales a `lib/ventas.ts` y `lib/confirmar-pedido.ts` del panel.
- Un aviso con `entity: "pedido"` y la búsqueda abren el pedido por su id. En `entity: "pago"` el id es el de la transacción, así que solo abre la lista.

## Fuera de alcance

- Abrir la conversación donde se vendió: la API no devuelve `conversation_id` en el pedido.
- Pago manual con método y valor recibido (HU-MOS-02), historia (HU-MOS-04) y factura (HU-MOS-05).

## Resultado

Usa rutas que ya existen en agent-core; no cambia el contrato. Falta verlo en un teléfono.
