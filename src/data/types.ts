export type LocationType = 'physical' | 'auto' | 'machine' | 'exit'
export type UnitType = 'Paquete' | 'Cliente' | 'Chapa individual' | 'Sobrante'
export type MovementType = 'Entrada' | 'Reubicación' | 'Envío al almacén' | 'Envío a máquina' | 'Salida' | 'Retorno' | 'División de stock' | 'Ajuste de cantidad' | 'Consumo' | 'Retal guardado'

export type Zone = { id: string; code: string; description: string; active: boolean }
export type Rack = { id: string; zoneId: string; number: number; description: string; active: boolean }
export type Position = { id: string; rackId: string; number: number; description: string; active: boolean }
export type Material = { id: string; reference: string; name: string; thickness: number; length: number; width: number; category: string; active: boolean }
export type Machine = { id: string; name: string; description: string; active: boolean }

export type MapElementType = 'zone' | 'rack' | 'area' | 'machine' | 'line' | 'label' | 'door'
/** Destino operativo que representa un área o un acceso del plano. */
export type ElementRole = 'auto' | 'exit'
export type MapElement = {
  id: string
  type: MapElementType
  x: number
  y: number
  width: number
  height: number
  title: string
  zoneId?: string
  rackId?: string
  machineId?: string
  role?: ElementRole
  storageMode?: 'rack' | 'floor'
  orientation?: 'horizontal' | 'vertical'
  rotation?: number
}

export type StockUnit = {
  id: string
  /** Código de la etiqueta física. No cambia nunca, aunque el paquete se mueva. */
  internalCode: string
  materialId: string
  quantity: number
  unitType: UnitType
  locationType: LocationType
  positionId?: string
  destinationName?: string
  /** Cuándo llegó a su ubicación actual. Ordena la pila de un hueco: el último queda arriba. */
  placedAt?: string
  batch?: string
  supplier?: string
  /** Referencia impresa en la etiqueta del paquete. */
  labelReference?: string
  /** Colada: identifica la fundición y enlaza con el certificado del material. */
  heat?: string
  /** Fecha de entrada de la etiqueta, AAAA-MM-DD. */
  entryDate?: string
  observations?: string
  order?: string
  /** `out`: salió del taller y puede volver. `consumed`: se gastó en una máquina. */
  status: 'active' | 'out' | 'consumed'
  notes?: string
  parentId?: string
  remnantLength?: number
  remnantWidth?: number
}

export type Movement = {
  id: string
  stockUnitId: string
  /** En un movimiento parcial, el paquete del que se separó la cantidad. */
  parentUnitId?: string
  movementType: MovementType
  source: string
  destination: string
  quantity: number
  partial?: boolean
  /** Copia de los datos en el momento del movimiento: el historial no cambia si luego se edita el paquete. */
  unitCode?: string
  materialName?: string
  order?: string
  notes?: string
  createdAt: string
}

export type Store = {
  /** Nombre que el usuario da a su taller. */
  name?: string
  zones: Zone[]
  racks: Rack[]
  positions: Position[]
  materials: Material[]
  machines: Machine[]
  stock: StockUnit[]
  movements: Movement[]
  mapElements: MapElement[]
}

/** Cómo termina un trabajo de máquina. */
export type JobResult = {
  used: number
  /** Hueco al que vuelve lo que no se gastó. Sin él, sigue en la máquina. */
  restPositionId?: string
  remnant?: { length: number; width: number; positionId: string }
}
export type Destination = { type: LocationType; positionId?: string; name?: string }
export type NewMaterial = Omit<Material, 'id' | 'active' | 'reference'> & { reference?: string }
export type MaterialChoice = { materialId: string } | { newMaterial: NewMaterial }
export type UnitDetails = {
  quantity: number
  unitType: UnitType
  batch?: string
  supplier?: string
  /** Referencia impresa en la etiqueta del paquete. */
  labelReference?: string
  /** Colada: identifica la fundición y enlaza con el certificado del material. */
  heat?: string
  /** Fecha de entrada de la etiqueta, AAAA-MM-DD. */
  entryDate?: string
  observations?: string
  remnantLength?: number
  remnantWidth?: number
}
