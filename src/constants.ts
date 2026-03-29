import { Project, Floor, Room, Element, Feature } from './types';

export const INITIAL_PROJECT: Project = {
  name: "My New Home",
  floors: [
    {
      id: 'floor-1',
      name: 'Ground Floor',
      rooms: [],
      elements: [],
      zones: []
    }
  ]
};

export const ELEMENT_COLORS: Record<string, string> = {
  outlet: '#f59e0b', // Amber
  switch_single: '#3b82f6', // Blue
  switch_3way: '#3b82f6',
  switch_dimmer: '#3b82f6',
  switch_motion: '#3b82f6',
  light_recessed: '#facc15', // Yellow
  light_pendant: '#facc15',
  light_sconce: '#facc15',
  light_chandelier: '#facc15',
  data: '#8b5cf6',   // Violet
  sensor: '#10b981', // Emerald
  wiring: '#ec4899', // Pink
  other: '#6b7280',   // Gray
  furniture_sofa: '#92400e', // Brown
  furniture_chair: '#92400e',
  furniture_table: '#92400e',
  furniture_bed: '#92400e',
  cabinet_counter: '#d1d5db', // Light Gray
  cabinet_upper: '#d1d5db',
  cabinet_lower: '#d1d5db',
  appliance_fridge: '#94a3b8', // Slate
  appliance_stove: '#94a3b8',
  appliance_washer: '#94a3b8',
  appliance_dryer: '#94a3b8',
  desk_workstation: '#4b5563', // Dark Gray
  desk_chair: '#4b5563'
};

export const ROOM_COLORS = [
  '#fee2e2', '#fef3c7', '#ecfdf5', '#eff6ff', '#f5f3ff', '#fdf2f8',
  '#fce7f3', '#f3f4f6', '#dcfce7', '#d1fae5', '#e0f2fe', '#e0e7ff',
  '#ede9fe', '#fae8ff', '#f5f5f4', '#f5f5f5', '#fff7ed', '#fff1f2',
  '#fca5a5', '#fcd34d', '#6ee7b7', '#93c5fd', '#c4b5fd', '#f9a8d4',
  '#fda4af', '#e5e7eb', '#86efac', '#6ee7b7', '#7dd3fc', '#a5b4fc',
  '#d8b4fe', '#f0abfc', '#d6d3d1', '#d4d4d4', '#ffedd5', '#fee2e2'
];
