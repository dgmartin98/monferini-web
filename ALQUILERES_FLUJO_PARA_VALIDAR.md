# Flujo de administración de alquileres para validar

Esta propuesta describe un circuito posible usando lo que ya registra el CRM. No define reglas internas, porcentajes, plazos legales ni cálculos de liquidación. Monferini debe confirmar las decisiones abiertas antes de programar liquidaciones al propietario.

## Flujo propuesto

1. **Contrato vigente.** Registrar el inmueble, fechas, monto mensual inicial, moneda y locadores, locatarios y garantes. Los aumentos se ingresan manualmente con porcentaje y fecha de vigencia conforme al contrato.
2. **Obligaciones del período.** Cargar cada importe que se debe controlar (alquiler, expensas u otro concepto), moneda, período y vencimiento. El CRM no genera vencimientos por sí solo.
3. **Cobros.** Registrar cada pago total o parcial contra su obligación, con fecha, medio de pago y referencia del comprobante. El saldo y el estado se calculan desde la obligación y sus pagos activos.
4. **Gastos del inmueble.** Hoy pueden registrarse como egresos en Movimientos, con categoría, contacto y rol opcionales. No están vinculados directamente a un inmueble ni a un contrato, y el CRM no determina si un gasto corresponde al propietario o al inquilino.
5. **Cierre del período.** Reunir obligaciones, pagos y gastos que Monferini confirme como atribuibles al inmueble. El CRM todavía no calcula una liquidación ni un saldo a rendir.
6. **Honorarios y rendición.** Aplicar únicamente la regla que Monferini defina para el contrato y el período; registrar importe, moneda, comprobantes, saldo resultante y pago al propietario cuando se acuerden sus datos y controles.
7. **Comprobantes e historial.** Hoy el CRM guarda referencias de comprobantes en texto, no archivos. La liquidación y su historial no están modelados.

## Datos que ya guarda el CRM

- Contrato, inmueble, fechas, partes, monto mensual inicial y moneda.
- Historial de aumentos manuales con fecha de vigencia, porcentaje, alquiler previo y nuevo.
- Obligaciones con concepto, período, importe, moneda y vencimiento.
- Pagos parciales con fecha, medio y referencia a comprobante; saldo y estado calculados.
- Movimientos generales de ingresos y egresos con categoría opcional, contacto/rol opcionales, medio y referencia.

## Datos o decisiones que faltan

- Qué fecha inicia y cierra cada período, quién lo cierra y si se puede reabrir.
- Qué gastos se imputan al inmueble o contrato, quién los aprueba y qué comprobantes requieren.
- Cómo se determina el honorario, su base, momento de cálculo y tratamiento de ajustes o gastos.
- Cómo se calcula el saldo a rendir y cómo se registra el pago al propietario, con fecha, medio y comprobante.
- Qué informes, estados y autorizaciones necesita cada rol.
- Si la liquidación debe congelar una copia de los datos usados para que cambios posteriores no alteren un cierre histórico.

## Prevención de duplicados y monedas

- `Payments` es la fuente de los cobros aplicados a obligaciones de alquiler.
- `FinancialMovements` registra movimientos generales de la inmobiliaria. No se debe volver a cargar allí un cobro que ya está en `Payments`.
- Si se necesita una caja consolidada, deberá leer ambos orígenes de forma coordinada y definir claramente cuáles movimientos participan, sin duplicar importes.
- Mantener ARS y USD en totales y saldos separados. No convertir monedas hasta que Monferini defina una fuente y una fecha de tipo de cambio.

## Preguntas para Monferini

1. ¿Cuál es el calendario de cierre por inmueble o contrato, quién lo prepara y quién lo aprueba?
2. ¿Qué gastos se descuentan de la rendición al propietario y cómo se vinculan a un inmueble, contrato y comprobante?
3. ¿Cómo se determina el honorario de administración para cada contrato y cuándo se registra?
4. ¿Qué datos debe guardar cada liquidación y qué comprobante se entrega al propietario?
5. ¿Cómo se registran pagos parciales, pagos sin identificar, devoluciones y correcciones después de cerrar un período?
6. ¿Una liquidación aprobada se puede reabrir? ¿Qué roles pueden aprobarla, corregirla o anularla?
7. ¿Se mantienen saldos separados por moneda o existe una regla acordada para convertir importes?
