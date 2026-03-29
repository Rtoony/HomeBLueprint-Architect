export type Unit = number; // in feet

export interface Project {
  name: string;
  floors: Floor[];
}

export interface Floor {
  id: string;
  name: string;
  rooms: Room[];
  elements: Element[];
  zones?: Zone[];
}

export interface Zone {
  id: string;
  name: string;
  roomIds: string[];
  color: string;
}

export interface RoomSegment {
  id: string;
  x: Unit;
  y: Unit;
  width: Unit;
  height: Unit;
}

export interface Room {
  id: string;
  name: string;
  x: Unit;
  y: Unit;
  width: Unit;
  height: Unit;
  segments?: RoomSegment[];
  color: string;
  features: Feature[];
  wallThickness?: Unit; // in feet, default 0.5
  locked?: boolean;
}

export type FeatureType = 'door' | 'window';

export interface Feature {
  id: string;
  type: FeatureType;
  x: Unit; // relative to room or absolute? Let's go absolute for simplicity in rendering
  y: Unit;
  width: Unit;
  thickness?: Unit;
  orientation: 'horizontal' | 'vertical';
  connectedRoomIds?: string[];
}

export type ElementType = 
  | 'outlet' 
  | 'switch_single' | 'switch_3way' | 'switch_dimmer' | 'switch_motion'
  | 'light_recessed' | 'light_pendant' | 'light_sconce' | 'light_chandelier'
  | 'data' | 'sensor' | 'wiring' | 'other'
  | 'furniture_sofa' | 'furniture_chair' | 'furniture_table' | 'furniture_bed'
  | 'cabinet_counter' | 'cabinet_upper' | 'cabinet_lower'
  | 'appliance_fridge' | 'appliance_stove' | 'appliance_washer' | 'appliance_dryer'
  | 'desk_workstation' | 'desk_chair';

export interface Element {
  id: string;
  type: ElementType;
  name: string;
  x: Unit;
  y: Unit;
  metadata?: Record<string, any>;
  locked?: boolean;
}

export const GRID_SIZE = 0.5; // 0.5 feet
export const SNAP_SIZE = 0.5;
