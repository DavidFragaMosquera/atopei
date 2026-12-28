# Arquitectura de Atopei

Aplicación web de una sola página. Todo ocurre en el navegador: no hay servidor propio, base de datos ni cuentas. Las reglas de negocio y sus motivos están en [CONTEXTO](CONTEXTO.md).

## Piezas

```mermaid
flowchart LR
  subgraph navegador [Navegador]
    UI["Pantallas y paneles<br/>views, panels, ui"]
    MAP["Plano SVG<br/>map"]
    COUNT["Contar chapas<br/>counter"]
    RULES["Reglas puras<br/>data/stock y map/layout"]
    STORE[("localStorage<br/>demo y taller propio")]
  end
  UI --> MAP
  UI -->|pide una operación| RULES
  RULES -->|estado nuevo o error| UI
  UI -->|guarda| STORE
  STORE -->|carga y actualiza| UI
  UI --> COUNT
  COUNT -->|propone un número| UI
```

- **Las pantallas no cambian los datos.** Piden la operación a una función pura, que devuelve el estado siguiente o un error explicado.
- **El contador propone y la persona decide.** La foto se procesa en el dispositivo y no se guarda.
- **El contador se descarga solo al abrirlo,** para que el arranque sea ligero.

## Modelo de datos

```mermaid
erDiagram
  ZONE ||--o{ RACK : contiene
  RACK ||--|{ POSITION : tiene
  POSITION |o--o{ STOCK_UNIT : guarda
  MATERIAL ||--o{ STOCK_UNIT : describe
  STOCK_UNIT ||--o{ MOVEMENT : registra
  STOCK_UNIT |o--o{ STOCK_UNIT : "se separa de"
  MACHINE |o--o{ STOCK_UNIT : "trabaja con"
  MAP_ELEMENT |o--o| ZONE : dibuja
  MAP_ELEMENT |o--o| RACK : dibuja
  MAP_ELEMENT |o--o| MACHINE : dibuja
```

| Entidad | Lo importante |
|---|---|
| `StockUnit` | Un paquete. Su código interno no cambia aunque se mueva. Está en un hueco o en un destino |
| `Movement` | Copia el material y el código de ese momento, así que el historial no se reescribe |
| `MapElement` | Solo dibujo y posición. Mover el plano no cambia cantidades |
| `Store` | Todo lo anterior junto: es lo que se guarda y lo que va en una copia |

Las máquinas se enlazan con su material por nombre, y por eso el nombre es único. Los tipos completos están en [`src/data/types.ts`](../src/data/types.ts).

## Vida de un paquete

```mermaid
stateDiagram-v2
  [*] --> Activo: registrar
  Activo --> Activo: mover o repartir
  Activo --> Fuera: enviar a salida
  Fuera --> Activo: devolver
  Activo --> Gastado: terminar trabajo
  Gastado --> [*]
```

Al terminar un trabajo, las chapas enteras vuelven a un hueco o siguen en la máquina, y de lo gastado puede nacer un retal.

## Recorrido de un movimiento

```mermaid
sequenceDiagram
  actor O as Operario
  participant P as Panel Mover
  participant R as moveStock
  participant S as localStorage
  O->>P: paquete, destino y cantidad
  P->>R: estado actual y petición
  alt no es válido
    R-->>P: error explicado
  else es válido
    R-->>P: estado nuevo y movimiento en el historial
    P->>S: guardar
    P-->>O: aviso con «Deshacer»
  end
```

## Seguridad y privacidad

- No hay secretos ni variables de entorno: nada que filtrar al publicar.
- Los talleres y las fotos no salen del dispositivo. La versión publicada cuenta las visitas con Vercel Web Analytics, sin cookies. `vercel.json` aplica una política de contenido que solo permite el propio dominio.
- Los datos quedan en el navegador de cada persona. Cualquiera con acceso a ese equipo puede verlos.
- Una copia de seguridad se valida antes de restaurarla: origen, versión, tamaño y coherencia básica.

## Límites conocidos

- Un solo navegador por taller: no hay sincronización ni usuarios.
- `localStorage` tiene un tamaño limitado y se borra si se limpian los datos del navegador.
- El salto a varios dispositivos está en la [hoja de ruta](HOJA-DE-RUTA.md): las reglas puras pasarían al servidor.
