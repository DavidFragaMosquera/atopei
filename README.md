<div align="center">

<img src="public/icono.svg" width="84" alt="">

# Atopei!

*«Encontré», en gallego. Lo que dices cuando la chapa aparece a la primera.*

**Deja de buscar chapas. Mira dónde están.**

Plano interactivo para localizar, mover y contar el material de un taller de corte láser.

**[Probar la demo](https://atopei.vercel.app/)**, sin registro ni instalación.

[![Comprobar](https://github.com/DavidFragaMosquera/atopei/actions/workflows/comprobar.yml/badge.svg)](https://github.com/DavidFragaMosquera/atopei/actions/workflows/comprobar.yml)
[![Licencia: derechos reservados](https://img.shields.io/badge/licencia-todos%20los%20derechos%20reservados-14283a)](LICENSE)

[Qué resuelve](#el-problema) · [Qué hace](#qué-hace) · [Probarla](#probarla) · [Cómo está hecha](#cómo-está-hecha) · [Arquitectura](docs/ARQUITECTURA.md) · [Qué viene](docs/HOJA-DE-RUTA.md) · [English](README.en.md)

![Buscar una chapa, moverla a otro hueco y contar una pila con una foto](docs/demo.gif)

</div>

## El problema

En un taller de chapa, el material está en estanterías, en el suelo, al pie de la máquina o a medio usar. Saber dónde queda un paquete de 5 mm suele depender de quién lo dejó, y encontrarlo cuesta un paseo por la nave.

Los programas de gestión suelen decir **cuánto** hay. Al operario le falta saber **en qué hueco**, y poder apuntarlo en segundos y con guantes.

Atopei dibuja el taller y lo pone todo a la vista. Buscas, el hueco se enciende y el plano te lo dice: *Atopei!*

## Qué hace

### Dibuja tu taller

Cada nave es distinta, así que el plano se crea desde cero: a mano, con una guía, o respondiendo unas preguntas. Zonas, estanterías y máquinas llevan los nombres que ya se usan.

![Asistente que genera el plano a partir de unas preguntas](docs/crear.png)

### Encuentra el material como se pide en el taller

`s275 5`, `inox 2mm`, `3000x1500`, un lote, una colada o `A-5-03`. Un número suelto se entiende como espesor. El plano enciende los sitios que coinciden y atenúa el resto.

![Resultados de «s275 5» en la lista y en el plano](docs/buscar.png)

### Cuenta una pila con una foto

Se marca la primera y la última chapa, y la app cuenta las de en medio y **señala cada una** para que se pueda comprobar. Todo ocurre en el dispositivo: la foto no se envía a ningún sitio.

![Conteo de una pila de chapas con cada canto marcado](docs/contar.png)

### Cierra el trabajo de la máquina

Cuántas se han gastado, cuáles vuelven a su hueco y qué retal se guarda. En una sola pantalla, para que el stock siga cuadrando.

![Cierre de un trabajo: gastadas, devueltas y retal](docs/terminar.png)

### Y además

- **Mover** en tres toques: paquete, destino y confirmar. Entero o una parte, y se puede deshacer.
- **Registrar** con los datos de la etiqueta del palet. Si llegan varios iguales, el siguiente ya está escrito.
- **Aprovechar retales:** se escribe la medida de la pieza y salen los sobrantes que sirven, el más ajustado primero.
- **Historial** de cada paquete, desde que entra hasta que se gasta.
- **PC, tablet y móvil**, con botones pensados para guantes.

<div align="center"><img src="docs/movil.png" width="720" alt="Atopei en móvil: plano, búsqueda y mover"></div>

## Probarla

Necesitas [Node.js](https://nodejs.org) 22.12 o posterior.

```bash
git clone https://github.com/DavidFragaMosquera/atopei.git
cd atopei
npm install
npm run dev
```

Abre la dirección que aparece y elige **Explorar la demo**. No hace falta cuenta ni base de datos. Los datos de la demo son ficticios y van aparte de los tuyos.

## Decisiones que explican el resultado

| Decisión | Por qué |
|---|---|
| El plano es la pantalla principal | La memoria de un taller es espacial: «al fondo, junto a la plegadora» |
| Cada hueco dibuja su pila de canto | El color dice la familia y la altura, cuánto queda, sin leer nada |
| Un paquete entero conserva su código al moverse | La etiqueta pegada tiene que seguir valiendo |
| Contar propone, nunca corrige solo | Una foto con reflejos puede fallar. Decide la persona |
| Cambiar una cantidad exige un motivo | Un descuadre sin explicación no se puede investigar |
| Se habla de «hierro» y de «retales» | La app se adapta al taller, no al revés |

## Cómo está hecha

**React, TypeScript y Vite.** Sin librerías de interfaz, de gráficos ni de visión: el plano es SVG propio y el contador, un algoritmo escrito para esto.

```
src/
  data/      reglas de stock, búsqueda, guardado y demo
  map/       plano, zoom, dibujo de elementos y editor
  counter/   conteo de chapas en una foto
  panels/    buscar, mover, registrar, terminar trabajo
  views/     portada, asistente, inventario, historial, ajustes
```

- **Las reglas están separadas de la pantalla.** Son funciones puras: reciben el estado y devuelven el siguiente, o un error explicado. Podrían pasar a un servidor sin rehacer la interfaz.
- **El contador no usa distancias fijas.** Endereza la imagen, busca el ritmo de las juntas y elige la cantidad que mejor lo explica, incluso cuando dos chapas se tocan. Si la pila es irregular, cambia de estrategia y avisa.
- **50 tests** cubren movimientos, cierres imposibles, búsqueda, generación del plano, datos antiguos y el conteo de una foto real de 32 chapas.

```bash
npm test         # tests
npm run build    # tipos y compilación
```

- [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md): piezas, modelo de datos y recorrido de un movimiento, con diagramas.
- [`docs/CONTEXTO.md`](docs/CONTEXTO.md): reglas de negocio y decisiones, cada una con su motivo.

## Hasta dónde llega hoy

Es un prototipo funcional, no un producto en producción.

- Los datos se guardan en **un solo navegador**. Se pueden descargar y restaurar, pero todavía no se comparten entre dispositivos.
- No hay usuarios: el historial dice qué se movió y cuándo, no quién.
- El conteo es una ayuda, no una medición. Está probado con pocas fotos reales, y con reflejos o separadores puede fallar por alguna chapa.

Lo siguiente está ordenado en la [hoja de ruta](docs/HOJA-DE-RUTA.md).

## Autor

**David Fraga Mosquera.** Atopei nace de un problema de taller visto de cerca y de una idea: la digitalización funciona cuando se diseña desde el puesto de trabajo.

Me interesa la **digitalización de procesos industriales**. Si en tu planta hay algo que todavía se resuelve con papel, memoria o paseos, me encantará que me lo cuentes: [github.com/DavidFragaMosquera](https://github.com/DavidFragaMosquera).

## Licencia

© 2026 David Fraga Mosquera. **Todos los derechos reservados.** El código está a la vista para revisarlo y probar la demo. Para usarlo en una empresa, copiarlo o modificarlo hace falta permiso por escrito: [ver licencia](LICENSE). Las [bibliotecas y tipografías de terceros](public/terceros.txt) conservan las suyas.
