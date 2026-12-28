# Hoja de ruta

Qué viene, en qué orden y por qué. El orden puede cambiar con lo que se aprenda usándola en un taller.

**Cómo se decide:** primero lo que hace que el stock sea fiable, después lo que ahorra pasos y, al final, lo que necesita infraestructura. Si algo no ayuda al operario, no entra.

## Hecho en la 1.0

- Plano propio desde cero, con editor y asistente.
- Registrar, buscar, mover, corregir e historial.
- Contar chapas con una foto.
- Cerrar trabajos de máquina: gastado, devuelto y retal.
- PC, tablet y móvil.

## 1. Probar en condiciones reales

Antes de añadir nada grande, comprobar que lo que hay aguanta.

- [ ] Una semana de uso con material real: ¿cuadra el stock al final?
- [ ] Legibilidad con polvo, reflejos y luz de nave.
- [ ] Botones con guantes.
- [ ] Conteo con más fotos: distintos espesores, materiales, luces y separadores. Anotar acierto y error.

**Listo cuando** se sepa cuántas veces falla y por qué.

## 2. Que no se pierda nada

- [ ] Recordar la copia de seguridad si hace días que no se descarga.
- [ ] Exportar inventario e historial a CSV.
- [ ] Recuento por zonas: recorrer una estantería confirmando lo que hay.

## 3. Menos pasos

- [ ] Aviso de mínimo por material: «quedan 5 chapas de S275 de 5 mm».
- [ ] Reservar material para un trabajo.
- [ ] Unir dos paquetes iguales del mismo lote.
- [ ] Instalable y con funcionamiento sin conexión.

## 4. Etiquetas

- [ ] Imprimir etiqueta con QR para paquetes y huecos.
- [ ] Escanear el QR para abrir la ficha o elegir destino.
- [ ] Leer la etiqueta del proveedor con la cámara. Hay que hacer una prueba antes: cada proveedor usa un formato.

## 5. Un taller, varios dispositivos

El cambio más grande, y el que la convierte en herramienta de equipo.

- [ ] Base de datos compartida. Las reglas de `src/data/stock.ts` pasan a ejecutarse en el servidor como operaciones completas: o se hace todo, o nada.
- [ ] Usuarios, para saber quién hizo cada movimiento.
- [ ] Dos personas moviendo lo mismo a la vez.
- [ ] Seguir trabajando sin cobertura y sincronizar después.

## 6. Conectar con lo que ya hay

Solo con un caso real delante.

- [ ] Importar entradas desde el ERP.
- [ ] Recibir de la programación del láser qué se va a consumir.
- [ ] Nombre configurable para el almacén automatizado, para quien ya lo llame de otra forma.
- [ ] Indicadores: rotación, retales aprovechados, tiempo de búsqueda.

## Fuera de alcance

Compras, costes, nesting y planificación de producción. Ya hay programas para eso, y Atopei es útil por no intentarlo.
