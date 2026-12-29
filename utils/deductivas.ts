/**
 * Deductivas (columna "Nota de Crédito" de Pagos 2026) contra el monto máximo.
 *
 * Una deductiva no se le paga al proveedor, pero ese importe ya se facturó:
 * no es saldo pendiente del contrato. Por eso
 *
 *   saldo restante = monto máximo − pagado − deductivas
 *   avance         = (pagado + deductivas) ÷ monto máximo
 *
 * "Pagado" sigue siendo lo que de verdad se pagó, ya sin la deductiva.
 */

/**
 * Lo que la deductiva le quitó al pago de un mes. Nunca más que lo facturado:
 * si la nota es mayor, el pago del mes queda en cero y el resto no cuenta.
 */
export const deductivaAplicada = (facturado: number, nota: number) => Math.max(0, Math.min(facturado, nota));

/** Lo que falta por pagar, sin bajar de cero. */
export const saldoRestante = (maximo: number, pagado: number, deductivas: number) =>
  Math.max(0, Math.round((maximo - pagado - deductivas) * 100) / 100);

/** Avance en %, sin tope: pasa de 100 si se facturó de más. */
export const avanceContrato = (maximo: number, pagado: number, deductivas: number) =>
  (maximo > 0 ? ((pagado + deductivas) / maximo) * 100 : 0);
