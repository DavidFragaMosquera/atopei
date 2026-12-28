# Contexto de Atopei

El nombre visible está solo en `src/brand.ts`. Lo que viene después está en la [hoja de ruta](HOJA-DE-RUTA.md).

Hoja viva con lo que hay que tener presente antes de tocar el proyecto. Si una decisión cambia, se cambia aquí en el mismo commit.

Última revisión: 28 de diciembre de 2026, versión 1.0.

## 1. Qué es

Una aplicación web para **dibujar el plano de un taller y localizar en él la chapa**: qué material hay, cuánto queda, en qué hueco está y por dónde ha pasado.

**La idea central:** cada taller es distinto, así que **el plano lo crea el usuario desde cero**. Dibuja sus zonas, estanterías y máquinas, y les pone nombre. El taller que trae la app es solo una demo, nunca el punto de partida obligatorio.

- **Objetivo:** que un operario encuentre y apunte material en segundos, y que se pueda usar de verdad.
- **Objetivo después:** crecer hacia datos compartidos, usuarios y QR.
- **Filtro para decidir:** si algo no ayuda al operario ni se entiende en un minuto al verlo, no entra.
- **Usuario:** operario de taller de corte láser, con prisa y quizá con guantes.
- **Dispositivos:** sobre todo PC fijo; también tablet y móvil.
- **Idioma:** español en toda la interfaz.

### Qué no es

Ni ERP ni MES. Fuera de alcance: compras, costes, proveedores como módulo, nesting, planificación, RFID e integración con programas de láser o almacenes automatizados. El almacén automatizado solo existe como destino: no se gestiona lo que tiene dentro.

## 2. Vocabulario

| Palabra | Significado |
|---|---|
| Zona | Parte del taller, con código de 1 a 3 letras o números y un nombre libre |
| Estantería | Mueble de almacenaje dentro de una zona, con número |
| Suelo | Igual que una estantería, pero para material apoyado en el suelo |
| Hueco | Posición concreta dentro de una estantería o suelo |
| Paquete | Unidad de stock: una o varias chapas iguales que se mueven juntas |
| Sobrante | Paquete con medidas propias, distintas del formato de catálogo |
| Material | Ficha del catálogo: calidad (con acabado, como `S275JR DEC`), espesor, formato y familia |
| Etiqueta | La que trae el palet: calidad, espesor, formato, lote, proveedor, fecha de entrada, referencia y colada |
| Trabajo | Lo que se corta con el material enviado a una máquina. Se cierra diciendo cuánto se gastó |
| Colada | Número de fundición. Enlaza con el certificado del material |
| Código interno | El que pone Atopei (`ATP-26-0001`). No es la referencia de la etiqueta |
| Destino | Dónde puede ir un paquete: hueco, máquina, almacén automatizado o salida |

El código de un hueco es **zona-estantería-hueco**, por ejemplo `A-5-03`. Se calcula siempre a partir de sus partes y no se guarda como texto.

## 3. Reglas de negocio

### Plano
1. Una estantería pertenece siempre a una zona. Por eso la zona se dibuja primero.
2. El código de zona es único. El número de estantería es único dentro de su zona.
3. El nombre de una máquina es único: el stock que hay en ella se enlaza por nombre.
4. Una estantería tiene entre 1 y 24 huecos.
5. No se puede borrar un hueco, una estantería o una máquina con material, ni una zona con estanterías.
6. Deshacer y rehacer respetan la regla anterior.
7. Mover una zona arrastra sus estanterías.
8. Dibujar el plano nunca cambia cantidades de material.
9. Solo puede haber un elemento marcado como almacén automatizado y uno como salida.
10. El plano es **esquemático**: sin escala ni medidas reales.
11. Cada sitio tiene código, para localizar, y nombre libre, para reconocerlo.
12. El almacén automatizado solo se ofrece como destino si está dibujado. La salida se ofrece siempre.

### Inicio, demo y taller propio
1. **Toda visita nueva empieza en la portada**, también si ya hay taller: entonces el botón principal lo abre por su nombre. Recargar la pestaña devuelve a donde se estaba.
2. La demo y el taller propio **se guardan por separado**. Lo que se hace en uno no cambia el otro.
3. Un taller nuevo empieza vacío del todo: sin zonas, sin material y sin catálogo.
4. Hay un solo taller propio. Empezar otro lo sustituye, previo aviso, y deja una copia de emergencia del anterior.
5. Se crea de dos formas: dibujándolo o respondiendo unas preguntas que generan un primer plano editable.
6. El taller tiene nombre propio, que se ve en todas las pantallas. Se pide al crearlo, es opcional y se cambia en Ajustes.
7. La guía avanza sola al hacer cada paso, se puede ocultar y se recupera con «?». Nunca bloquea la app.

### Stock
1. Las cantidades son enteros mayores que cero.
2. Mover no cambia el total de chapas.
3. Mover un paquete entero **conserva su código**: la etiqueta física sigue valiendo.
4. Mover una parte crea un paquete nuevo, enlazado con el original (`ATP-26-0002` → `ATP-26-0002-2`).
5. Un hueco admite varios paquetes. El último en llegar queda arriba.
6. Un trabajo de máquina se cierra diciendo cuántas chapas se gastaron. Las enteras vuelven a un hueco **con el mismo código**, o siguen en la máquina. De lo gastado se puede guardar un retal, que hereda la etiqueta y no puede ser mayor que la chapa.
   Lo gastado sale del stock y no se puede mover ni corregir, pero su ficha y su historial se conservan.
7. Una salida deja de contar como stock, pero el paquete y su historial se conservan y se puede devolver.
8. El registro sigue la etiqueta del palet. Todos sus datos son opcionales salvo calidad, espesor, formato y cantidad. La fecha de entrada propone hoy. Un sobrante necesita largo y ancho reales.
9. Cambiar una cantidad exige un motivo y queda como «Ajuste de cantidad».
10. Corregir un paquete afecta solo a ese paquete. Editar el catálogo afecta a todos los de ese material, y se avisa.

11. Hay cuatro familias: **Hierro, Inoxidable, Aluminio y Otros** (latón, cobre…). Se propone según la calidad escrita, y manda la que se elija.
12. Al elegir material hay dos atajos: **el último que entró y el que más ha entrado** (si coinciden, el siguiente más usado). El resto se busca o se filtra por familia, material, espesor o referencia. Nunca se muestra el catálogo entero.
13. Un registro a medias se conserva al cambiar de pantalla. Solo se pierde al cancelar, al recargar o al cambiar de taller.
14. Tras registrar se ofrece «Registrar otro igual»: copia todo menos el hueco.
15. Al registrar y mover se sugieren huecos: primero con el mismo material, luego libres en estanterías de su familia. Es solo una ayuda.
16. Al separar una parte, el paquete nuevo hereda los datos de la etiqueta.

### Contar chapas
1. Está en: inicio del panel, registrar, hueco, ficha y mover.
2. **Contar nunca cambia el stock por sí solo.** Propone un número, y la persona confirma.
3. Al comprobar un paquete, compara con lo anotado. Si no cuadra, prepara la corrección con el motivo «Conteo con foto».
4. Siempre se ven las marcas y se pueden añadir o quitar a mano.
5. La foto no se guarda ni sale del dispositivo.
6. Se llama «Contar chapas» en toda la app.
7. Las marcas aparecen una a una mientras sube el número. Los dos extremos se arrastran en la foto y recuenta al soltar.
8. El ejemplo se cuenta solo, sin tener que marcar nada.

### Historial
1. Cada movimiento guarda el material y el código de ese momento: corregir después no lo reescribe.
2. El tipo sale del origen y el destino:

| De | A | Tipo |
|---|---|---|
| Recepción | Hueco | Entrada |
| Hueco | Hueco | Reubicación |
| Máquina, almacén automatizado o salida | Hueco | Retorno |
| Máquina | Gastado | Consumo |
| Máquina | Hueco, como retal | Retal guardado |
| Cualquiera | Máquina | Envío a máquina |
| Cualquiera | Almacén automatizado | Envío al almacén |
| Cualquiera | Salida | Salida |

3. «Deshacer» del aviso (unos 9 segundos) cancela la operación completa, también su línea del historial.

### Búsqueda
- Un número suelto menor de 100 es un espesor: `s275 5`.
- Dos números con una x son un formato, en cualquier orden: `3000x1500`.
- Un código existente es una ubicación, y devuelve también huecos vacíos: `A-5-03`, `A-5`.
- El resto se busca en calidad, familia, referencia, código, lote, colada, proveedor y observaciones.

## 4. Criterios de diseño

### Portada
- Mensaje: **deja de buscar chapas, mira dónde están**. El beneficio, antes que las funciones.
- Se prueba, no se cuenta: el plano de la portada se puede buscar y tocar, el conteo es real y los sobrantes responden.
- Solo afirma lo que la app hace. Nada de cifras, clientes ni opiniones inventadas.

### Aplicación

- El plano manda: ocupa la pantalla, y un único panel acompaña lo que se esté haciendo.
- Tareas frecuentes en tres toques o menos.
- **No hacer escribir dos veces.** Si la app puede deducirlo, proponerlo o recordarlo, lo hace, y la persona lo puede cambiar.
- Los botones no cambian de sitio: las cuatro familias se ven siempre, aunque alguna no tenga material.
- Hablar como en el taller: «Hierro», no «Acero al carbono».
- Texto de 14 px como mínimo y botones principales de 48 px.
- **Color con significado:** azul hierro, verde azulado inox, morado aluminio, amarillo otros. **Naranja solo para lo encontrado o seleccionado.** Verde solo para destinos. El color nunca va solo: siempre hay texto.
- Los huecos dibujan la pila de canto. Un hueco lleno equivale a 250 mm de pila; es orientativo, no la capacidad real.
- Tipografía Barlow y Barlow Condensed, incluidas en el proyecto para funcionar sin internet.
- En pantallas de hasta 860 px el panel pasa abajo y el menú, al pie.

## 5. Cómo está hecho

React 18, TypeScript y Vite. Sin librerías de interfaz ni de gráficos: el plano es SVG propio.

| Carpeta | Contenido |
|---|---|
| `src/data` | Tipos, reglas de stock, búsqueda, guardado, copias y demo |
| `src/map` | Plano, cámara, dibujo de elementos y editor |
| `src/counter` | Contar chapas: motor, foto y pantalla. Se descarga solo al abrirlo |
| `src/panels` | Buscar, hueco, mover, registrar, terminar trabajo y ficha |
| `src/views` | Inicio, asistente, inventario, sobrantes, historial y ajustes |
| `src/ui` | Piezas comunes |

- Las reglas viven en `data/stock.ts` (material) y `map/layout.ts` (plano). Son funciones puras que devuelven el estado nuevo o un error explicado. **La interfaz no modifica datos por su cuenta.** Así se podrán pasar a un servidor.
- Los datos se guardan en `localStorage`, y cada navegador tiene los suyos: `atopei-store` (taller propio), `atopei-demo`, `atopei-workspace` (cuál está abierto), `atopei-guide` y `atopei-emergency-backup`. Lo guardado con nombres anteriores de la app se trae solo al abrir.
- Los pasos de la guía están en `src/guide.ts`. El plano a partir de preguntas, en `map/generate.ts`.
- `migrateStore` pone al día datos antiguos. Cualquier cambio de formato pasa por ahí, con su test.
- El motor de conteo (`counter/stackCounter.ts`) no depende de la interfaz. Nació en una app móvil anterior y tiene sus propios tests.
- Rutas relativas (`base: './'`): se puede publicar en la raíz de un dominio o en una subcarpeta.
- La demo se publica en Vercel. Las cabeceras de seguridad están en `vercel.json`: la app no puede cargar ni enviar nada fuera de su propio dominio. Si se añade un servicio externo, hay que permitirlo ahí.
- Las piezas y sus diagramas, en [ARQUITECTURA](ARQUITECTURA.md).
- Antes de cada commit: `npm test` y `npm run build`.

## 6. Decisiones tomadas

| Fecha | Decisión | Motivo |
|---|---|---|
| 28-12-2026 | Quitar «Análisis» y «Ubicaciones» del menú | Repetían lo que ya muestra el plano |
| 28-12-2026 | **El plano se crea desde cero. La demo es opcional** | Es el concepto del producto |
| 28-12-2026 | Inicio con dos opciones, crear o demo, y guía que se puede ocultar en ambas | Quien llega entiende la app y puede probarla |
| 28-12-2026 | Crear dibujando, con preguntas, o sin ayuda | Cada persona elige |
| 28-12-2026 | Plano esquemático | Suficiente para localizar, y más rápido |
| 28-12-2026 | Código más nombre libre | El código localiza y el nombre se reconoce |
| 28-12-2026 | «Editar plano» siempre a la vista | Estaba escondido en Ajustes |
| 28-12-2026 | Integrar el contador en vez de enlazar otra app | El motor no tiene dependencias, pesa 9 KB y es lo que más distingue al proyecto |
| 28-12-2026 | El acabado va en la calidad: `S275JR DEC` | Así viene en la etiqueta, y evita un campo más |
| 28-12-2026 | No usar datos reales de etiquetas en demo, tests ni capturas | El repositorio será público |
| 28-12-2026 | «Hierro» en vez de «Acero al carbono», y familia «Otros» en amarillo | Es como se dice en el taller. Lo encontrado pasa a naranja para no confundirse |
| 28-12-2026 | Cada taller tiene nombre | Cercanía: es su taller, no una app genérica |
| 28-12-2026 | Foto de ejemplo sin fondo del taller | No enseñar instalaciones |
| 28-12-2026 | La app se llama **Atopei!**, «encontré» en gallego | Es lo que se dice al dar con la chapa. El signo va solo al final, como en gallego. Dentro de una frase, Atopei; en código y direcciones, `atopei` |
| 28-12-2026 | Al buscar, el plano dice «Atopei!» sobre el primer resultado y se quita solo | Une el nombre con lo que hace la app, sin tapar huecos |
| 28-12-2026 | La portada es siempre la primera pantalla | Explica la app en un vistazo |
| 28-12-2026 | En la foto de ejemplo se ve el palet, pero no el fondo | Es parte real de una pila; el taller no hace falta |
| 28-12-2026 | Cerrar trabajos cubre gastar, devolver y guardar retal | Los tres casos se dan, y sin ellos el stock deja de cuadrar |

| 28-12-2026 | Código visible, derechos reservados | Se puede revisar y probar, pero no reutilizar sin permiso |
| 28-12-2026 | «Almacén automatizado» en vez de una marca | La app no depende de ningún fabricante |

## 7. Preguntas abiertas

- ¿Conviene que un hueco admita varios paquetes apilados? Ahora sí.
- ¿Un taller nuevo debería traer calidades habituales? Ahora empieza vacío.
- ¿Un solo taller propio o varios guardados? Ahora uno, más la demo.
- ¿La «Referencia» de la etiqueta identifica el palet o el artículo? Ahora se guarda en el paquete.
