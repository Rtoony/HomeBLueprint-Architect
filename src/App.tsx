/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Plus, 
  Layers, 
  Square, 
  DoorOpen, 
  Square as WindowIcon, 
  Zap, 
  Network, 
  Download, 
  Trash2, 
  Settings,
  ChevronRight,
  ChevronDown,
  Home,
  MousePointer2,
  Grid3X3,
  Lightbulb,
  Cpu,
  Lock,
  ToggleRight,
  LampCeiling,
  Lamp,
  LampDesk,
  Sun,
  Sofa,
  Armchair,
  Table,
  Bed,
  Layout,
  Refrigerator,
  Microwave,
  WashingMachine,
  Monitor,
  MonitorCheck
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Project, Floor, Room, RoomSegment, Element, Feature, FeatureType, ElementType, SNAP_SIZE, Zone } from './types';
import { INITIAL_PROJECT, ELEMENT_COLORS, ROOM_COLORS } from './constants';
import ThreeDViewer from './components/ThreeDViewer';

export default function App() {
  const [project, setProject] = useState<Project>(INITIAL_PROJECT);
  const [activeFloorId, setActiveFloorId] = useState<string>(INITIAL_PROJECT.floors[0].id);
  const [tool, setTool] = useState<'select' | 'room' | 'door' | 'window' | ElementType | 'pan'>('select');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedId = selectedIds.length === 1 ? selectedIds[0] : null;
  const [zoom, setZoom] = useState(40); // pixels per foot
  const [pan, setPan] = useState({ x: 100, y: 100 });
  const [isPanning, setIsPanning] = useState(false);
  const [lastMousePos, setLastMousePos] = useState({ x: 0, y: 0 });
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawStart, setDrawStart] = useState<{ x: number, y: number } | null>(null);
  const [drawEnd, setDrawEnd] = useState<{ x: number, y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isResizing, setIsResizing] = useState(false);
  const [resizingId, setResizingId] = useState<string | null>(null);
  const [showGrid, setShowGrid] = useState(true);
  const [globalWallThickness, setGlobalWallThickness] = useState(0.5);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [is3D, setIs3D] = useState(false);

  const canvasRef = useRef<HTMLDivElement>(null);

  const activeFloor = useMemo(() => 
    project.floors.find(f => f.id === activeFloorId) || project.floors[0]
  , [project.floors, activeFloorId]);

  const zoneBounds = useMemo(() => {
    if (!activeFloor.zones) return [];
    return activeFloor.zones.map(zone => {
      const rooms = activeFloor.rooms.filter(r => zone.roomIds.includes(r.id));
      if (rooms.length === 0) return { ...zone, bounds: null };
      
      const minX = Math.min(...rooms.map(r => r.x));
      const minY = Math.min(...rooms.map(r => r.y));
      const maxX = Math.max(...rooms.map(r => r.x + r.width));
      const maxY = Math.max(...rooms.map(r => r.y + r.height));
      
      return {
        ...zone,
        bounds: {
          x: minX,
          y: minY,
          width: maxX - minX,
          height: maxY - minY
        }
      };
    });
  }, [activeFloor.zones, activeFloor.rooms]);

  // Helper to snap to grid
  const snap = (val: number) => snapToGrid ? Math.round(val / SNAP_SIZE) * SNAP_SIZE : val;

  // Helper to find wall snapping for doors and windows
  const findWallSnap = (x: number, y: number, tolerance: number = 1.0) => {
    let snapX = x;
    let snapY = y;
    let orientation: 'horizontal' | 'vertical' | undefined;
    const connectedRoomIds: string[] = [];

    activeFloor.rooms.forEach(room => {
      const onLeft = Math.abs(x - room.x) < tolerance && y >= room.y - tolerance && y <= room.y + room.height + tolerance;
      const onRight = Math.abs(x - (room.x + room.width)) < tolerance && y >= room.y - tolerance && y <= room.y + room.height + tolerance;
      const onTop = Math.abs(y - room.y) < tolerance && x >= room.x - tolerance && x <= room.x + room.width + tolerance;
      const onBottom = Math.abs(y - (room.y + room.height)) < tolerance && x >= room.x - tolerance && x <= room.x + room.width + tolerance;

      if (onLeft || onRight) {
        snapX = onLeft ? room.x : room.x + room.width;
        orientation = 'vertical';
        connectedRoomIds.push(room.id);
      } else if (onTop || onBottom) {
        snapY = onTop ? room.y : room.y + room.height;
        orientation = 'horizontal';
        connectedRoomIds.push(room.id);
      }
    });

    return { x: snapX, y: snapY, orientation, connectedRoomIds: Array.from(new Set(connectedRoomIds)) };
  };

  // Helper to find room-to-room snapping
  const findRoomSnap = (x: number, y: number, width: number, height: number, excludeId: string) => {
    let snapX = x;
    let snapY = y;
    const tolerance = 1.0;

    for (const room of activeFloor.rooms) {
      if (room.id === excludeId) continue;

      // Snap X (left edge, right edge, or aligning edges)
      if (Math.abs(x - room.x) < tolerance) snapX = room.x;
      else if (Math.abs(x - (room.x + room.width)) < tolerance) snapX = room.x + room.width;
      else if (Math.abs((x + width) - room.x) < tolerance) snapX = room.x - width;
      else if (Math.abs((x + width) - (room.x + room.width)) < tolerance) snapX = room.x + room.width - width;

      // Snap Y (top edge, bottom edge, or aligning edges)
      if (Math.abs(y - room.y) < tolerance) snapY = room.y;
      else if (Math.abs(y - (room.y + room.height)) < tolerance) snapY = room.y + room.height;
      else if (Math.abs((y + height) - room.y) < tolerance) snapY = room.y - height;
      else if (Math.abs((y + height) - (room.y + room.height)) < tolerance) snapY = room.y + room.height - height;
    }

    return { x: snapX, y: snapY };
  };

  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (e.button === 1 || tool === 'pan' || isSpacePressed) {
      setIsPanning(true);
      setLastMousePos({ x: e.clientX, y: e.clientY });
      return;
    }

    if (tool === 'select') {
      // If we clicked on the background, deselect
      if (e.target === e.currentTarget) {
        setSelectedIds([]);
      }
      return;
    }

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = snap((e.clientX - rect.left - pan.x) / zoom);
    const y = snap((e.clientY - rect.top - pan.y) / zoom);

    if (tool === 'room') {
      setIsDrawing(true);
      setDrawStart({ x, y });
      setDrawEnd({ x, y });
    } else if (tool === 'door' || tool === 'window') {
      // Find room(s) near the click for snapping
      const tolerance = 1.0;
      const snapped = findWallSnap(x, y, tolerance);

      updateActiveFloor({
        elements: [...activeFloor.elements, {
          id: `feat-${Date.now()}`,
          type: 'other',
          name: `${tool.charAt(0).toUpperCase() + tool.slice(1)}`,
          x: snapped.x,
          y: snapped.y,
          metadata: { 
            featureType: tool, 
            width: 3, 
            orientation: snapped.orientation || 'horizontal',
            connectedRoomIds: snapped.connectedRoomIds
          }
        }]
      });
    } else if (
      tool.startsWith('switch_') || 
      tool.startsWith('light_') || 
      tool.startsWith('furniture_') ||
      tool.startsWith('cabinet_') ||
      tool.startsWith('appliance_') ||
      tool.startsWith('desk_') ||
      ['outlet', 'data', 'sensor', 'wiring', 'other'].includes(tool)
    ) {
      const newElement: Element = {
        id: `el-${Date.now()}`,
        type: tool as ElementType,
        name: `${tool.split('_').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' ')}`,
        x,
        y
      };
      updateActiveFloor({
        elements: [...activeFloor.elements, newElement]
      });
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent) => {
    if (isPanning) {
      const dx = e.clientX - lastMousePos.x;
      const dy = e.clientY - lastMousePos.y;
      setPan(prev => ({ x: prev.x + dx, y: prev.y + dy }));
      setLastMousePos({ x: e.clientX, y: e.clientY });
      return;
    }

    if (isDragging && draggedId) {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;

      const mouseX = (e.clientX - rect.left - pan.x) / zoom;
      const mouseY = (e.clientY - rect.top - pan.y) / zoom;
      
      const newX = snap(mouseX - dragOffset.x);
      const newY = snap(mouseY - dragOffset.y);

      if (draggedId.startsWith('room-')) {
        const room = activeFloor.rooms.find(r => r.id === draggedId);
        if (room) {
          const snapped = findRoomSnap(newX, newY, room.width, room.height, draggedId);
          const dx = snapped.x - room.x;
          const dy = snapped.y - room.y;
          
          updateActiveFloor({
            rooms: activeFloor.rooms.map(r => {
              if (r.id === draggedId) {
                const updatedSegments = r.segments?.map(s => ({
                  ...s,
                  x: s.x + dx,
                  y: s.y + dy
                }));
                return { ...r, x: snapped.x, y: snapped.y, segments: updatedSegments };
              }
              return r;
            })
          });
        }
      } else {
        const el = activeFloor.elements.find(e => e.id === draggedId);
        const isFeature = el?.id.startsWith('feat-') || !!el?.metadata?.featureType;
        
        let finalX = newX;
        let finalY = newY;
        let finalOrientation = el?.metadata?.orientation;
        let finalConnectedRoomIds = el?.metadata?.connectedRoomIds;

        if (isFeature) {
          const snapped = findWallSnap(newX, newY, 1.0);
          finalX = snapped.x;
          finalY = snapped.y;
          if (snapped.orientation) finalOrientation = snapped.orientation;
          if (snapped.connectedRoomIds.length > 0) finalConnectedRoomIds = snapped.connectedRoomIds;
        }

        updateActiveFloor({
          elements: activeFloor.elements.map(el => el.id === draggedId ? { 
            ...el, 
            x: finalX, 
            y: finalY,
            metadata: isFeature ? { ...el.metadata, orientation: finalOrientation, connectedRoomIds: finalConnectedRoomIds } : el.metadata
          } : el)
        });
      }
      return;
    }

    if (isResizing && resizingId) {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;

      const mouseX = (e.clientX - rect.left - pan.x) / zoom;
      const mouseY = (e.clientY - rect.top - pan.y) / zoom;
      
      const room = activeFloor.rooms.find(r => r.id === resizingId);
      if (room) {
        let newWidth = snap(Math.max(SNAP_SIZE, mouseX - room.x));
        let newHeight = snap(Math.max(SNAP_SIZE, mouseY - room.y));
        
        // Snap resize to other rooms
        const tolerance = 1.0;
        for (const other of activeFloor.rooms) {
          if (other.id === resizingId) continue;
          if (Math.abs(room.x + newWidth - other.x) < tolerance) newWidth = other.x - room.x;
          else if (Math.abs(room.x + newWidth - (other.x + other.width)) < tolerance) newWidth = (other.x + other.width) - room.x;
          
          if (Math.abs(room.y + newHeight - other.y) < tolerance) newHeight = other.y - room.y;
          else if (Math.abs(room.y + newHeight - (other.y + other.height)) < tolerance) newHeight = (other.y + other.height) - room.y;
        }

        updateActiveFloor({
          rooms: activeFloor.rooms.map(r => r.id === resizingId ? { ...r, width: newWidth, height: newHeight } : r)
        });
      }
      return;
    }

    if (!isDrawing || !drawStart) return;

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = snap((e.clientX - rect.left - pan.x) / zoom);
    const y = snap((e.clientY - rect.top - pan.y) / zoom);
    setDrawEnd({ x, y });
  };

  const handleCanvasMouseUp = () => {
    setIsPanning(false);
    setIsDragging(false);
    setDraggedId(null);
    setIsResizing(false);
    setResizingId(null);
    if (isDrawing && drawStart && drawEnd) {
      const x = Math.min(drawStart.x, drawEnd.x);
      const y = Math.min(drawStart.y, drawEnd.y);
      const width = Math.max(SNAP_SIZE, Math.abs(drawStart.x - drawEnd.x));
      const height = Math.max(SNAP_SIZE, Math.abs(drawStart.y - drawEnd.y));

      const newRoom: Room = {
        id: `room-${Date.now()}`,
        name: `Room ${activeFloor.rooms.length + 1}`,
        x,
        y,
        width,
        height,
        color: ROOM_COLORS[activeFloor.rooms.length % ROOM_COLORS.length],
        features: [],
        wallThickness: globalWallThickness
      };

      updateActiveFloor({
        rooms: [...activeFloor.rooms, newRoom]
      });
    }
    setIsDrawing(false);
    setDrawStart(null);
    setDrawEnd(null);
  };

  const handleItemMouseDown = (e: React.MouseEvent, id: string, x: number, y: number) => {
    if (tool !== 'select') return;
    e.stopPropagation();
    
    if (e.shiftKey) {
      setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
    } else {
      if (!selectedIds.includes(id)) {
        setSelectedIds([id]);
      }
    }

    const room = activeFloor.rooms.find(r => r.id === id);
    const element = activeFloor.elements.find(el => el.id === id);
    if (room?.locked || element?.locked) return;

    setIsDragging(true);
    setDraggedId(id);

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const mouseX = (e.clientX - rect.left - pan.x) / zoom;
    const mouseY = (e.clientY - rect.top - pan.y) / zoom;

    setDragOffset({
      x: mouseX - x,
      y: mouseY - y
    });
  };

  const handleResizeMouseDown = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const room = activeFloor.rooms.find(r => r.id === id);
    if (room?.locked) return;
    
    setIsResizing(true);
    setResizingId(id);
    setSelectedIds([id]);
  };

  const updateActiveFloor = (updates: Partial<Floor>) => {
    setProject(prev => ({
      ...prev,
      floors: prev.floors.map(f => f.id === activeFloorId ? { ...f, ...updates } : f)
    }));
  };

  const addFloor = () => {
    const newFloor: Floor = {
      id: `floor-${Date.now()}`,
      name: `Floor ${project.floors.length + 1}`,
      rooms: [],
      elements: [],
      zones: []
    };
    setProject(prev => ({ ...prev, floors: [...prev.floors, newFloor] }));
    setActiveFloorId(newFloor.id);
  };

  const addZone = () => {
    const newZone: Zone = {
      id: `zone-${Date.now()}`,
      name: `Zone ${(activeFloor.zones?.length || 0) + 1}`,
      roomIds: [],
      color: ROOM_COLORS[(activeFloor.zones?.length || 0) % ROOM_COLORS.length]
    };
    updateActiveFloor({
      zones: [...(activeFloor.zones || []), newZone]
    });
    setSelectedIds([newZone.id]);
  };

  const mergeRooms = () => {
    const selectedRooms = activeFloor.rooms.filter(r => selectedIds.includes(r.id));
    if (selectedRooms.length < 2) return;

    // Use the first room as the base
    const baseRoom = selectedRooms[0];

    // Create segments from all rooms
    const allSegments: RoomSegment[] = [];
    
    selectedRooms.forEach(room => {
      if (room.segments && room.segments.length > 0) {
        allSegments.push(...room.segments);
      } else {
        allSegments.push({
          id: `seg-${room.id}`,
          x: room.x,
          y: room.y,
          width: room.width,
          height: room.height
        });
      }
    });

    // Calculate bounding box
    const minX = Math.min(...allSegments.map(s => s.x));
    const minY = Math.min(...allSegments.map(s => s.y));
    const maxX = Math.max(...allSegments.map(s => s.x + s.width));
    const maxY = Math.max(...allSegments.map(s => s.y + s.height));

    const mergedRoom: Room = {
      ...baseRoom,
      id: `room-${Date.now()}`,
      name: `${baseRoom.name} (Merged)`,
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
      segments: allSegments,
      features: selectedRooms.flatMap(r => r.features)
    };

    updateActiveFloor({
      rooms: [...activeFloor.rooms.filter(r => !selectedIds.includes(r.id)), mergedRoom]
    });
    setSelectedIds([mergedRoom.id]);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        if (document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
          e.preventDefault();
          setIsSpacePressed(true);
        }
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        // Only delete if not typing in an input
        if (document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
          deleteSelected();
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [selectedIds, activeFloor]);

  const duplicateSelected = () => {
    if (selectedIds.length === 0) return;

    const roomsToDuplicate = activeFloor.rooms.filter(r => selectedIds.includes(r.id));
    const elementsToDuplicate = activeFloor.elements.filter(el => selectedIds.includes(el.id));

    const newRooms = roomsToDuplicate.map(r => ({
      ...r,
      id: `room-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      x: r.x + 1,
      y: r.y + 1,
      name: `${r.name} (Copy)`
    }));

    const newElements = elementsToDuplicate.map(el => ({
      ...el,
      id: `el-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      x: el.x + 1,
      y: el.y + 1,
      name: `${el.name} (Copy)`
    }));

    updateActiveFloor({
      rooms: [...activeFloor.rooms, ...newRooms],
      elements: [...activeFloor.elements, ...newElements]
    });

    setSelectedIds([...newRooms.map(r => r.id), ...newElements.map(el => el.id)]);
  };

  const deleteSelected = () => {
    if (selectedIds.length === 0) return;
    
    const roomsToDelete = activeFloor.rooms.filter(r => selectedIds.includes(r.id));
    const elementsToDelete = activeFloor.elements.filter(el => selectedIds.includes(el.id));
    
    if (roomsToDelete.some(r => r.locked) || elementsToDelete.some(el => el.locked)) {
      alert("Some selected items are locked. Unlock them in properties to delete.");
      return;
    }

    let newRooms = activeFloor.rooms.filter(r => !selectedIds.includes(r.id));
    let newElements = activeFloor.elements.filter(e => !selectedIds.includes(e.id));
    let newZones = activeFloor.zones?.map(z => ({
      ...z,
      roomIds: z.roomIds.filter(id => !selectedIds.includes(id))
    })) || [];

    // Also handle deleting zones if they are selected
    newZones = newZones.filter(z => !selectedIds.includes(z.id));

    updateActiveFloor({ 
      rooms: newRooms,
      elements: newElements,
      zones: newZones
    });
    setSelectedIds([]);
  };

  const exportMarkdown = () => {
    let md = `# ${project.name} - Floor Plan Export\n\n`;
    project.floors.forEach(floor => {
      md += `## ${floor.name}\n`;
      md += `### Rooms\n`;
      floor.rooms.forEach(room => {
        const zone = floor.zones?.find(z => z.roomIds.includes(room.id));
        md += `- **${room.name}**: ${room.width}' x ${room.height}' at (${room.x}, ${room.y})${zone ? ` (Zone: ${zone.name})` : ''}\n`;
      });
      if (floor.zones && floor.zones.length > 0) {
        md += `\n### Zones\n`;
        floor.zones.forEach(zone => {
          const roomNames = floor.rooms.filter(r => zone.roomIds.includes(r.id)).map(r => r.name);
          md += `- **${zone.name}**: ${roomNames.join(', ') || 'No rooms'}\n`;
        });
      }
      md += `\n### Electrical & Smart Home Elements\n`;
      floor.elements.forEach(el => {
        md += `- **${el.name}** (${el.type}) at (${el.x}, ${el.y})\n`;
      });
      md += `\n---\n\n`;
    });

    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${project.name.replace(/\s+/g, '_').toLowerCase()}_summary.md`;
    link.click();
  };

  const exportProject = () => {
    const dataStr = JSON.stringify(project, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    const exportFileDefaultName = `${project.name.replace(/\s+/g, '_').toLowerCase()}_floorplan.json`;

    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
  };

  return (
    <div className="flex h-screen bg-[#f8f9fa] text-[#1a1a1a] font-sans overflow-hidden">
      {/* Sidebar */}
      <aside className="w-72 bg-white border-r border-gray-200 flex flex-col shadow-sm z-20">
        <div className="p-6 border-b border-gray-100">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-indigo-600 rounded-lg text-white">
              <Home size={20} />
            </div>
            <div className="flex-1">
              <input 
                className="font-bold text-lg bg-transparent border-none focus:ring-0 w-full p-0"
                value={project.name}
                onChange={e => setProject(prev => ({ ...prev, name: e.target.value }))}
                placeholder="Project Name"
              />
              <div className="text-[10px] text-gray-400 font-medium uppercase tracking-wider">Home Assistant Blueprint</div>
            </div>
          </div>
          
          <div className="grid grid-cols-2 gap-2">
            <button 
              onClick={addFloor}
              className="flex items-center justify-center gap-2 py-2 px-3 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-lg transition-colors text-xs font-medium"
            >
              <Plus size={14} /> Add Floor
            </button>
            <button 
              onClick={() => {
                if (confirm('Are you sure you want to clear the entire project?')) {
                  setProject(INITIAL_PROJECT);
                  setActiveFloorId(INITIAL_PROJECT.floors[0].id);
                  setSelectedIds([]);
                }
              }}
              className="flex items-center justify-center gap-2 py-2 px-3 bg-red-50 hover:bg-red-100 border border-red-100 text-red-600 rounded-lg transition-colors text-xs font-medium"
            >
              <Trash2 size={14} /> Clear
            </button>
          </div>

          {selectedIds.length >= 2 && selectedIds.every(id => id.startsWith('room-')) && (
            <div className="mt-4">
              <button 
                onClick={mergeRooms}
                className="w-full flex items-center justify-center gap-2 py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors text-xs font-medium shadow-sm"
              >
                <Network size={14} /> Merge Selected Rooms
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {/* Floors List */}
          <div>
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-2">
              <Layers size={14} /> Floors
            </h3>
            <div className="space-y-1">
              {project.floors.map(floor => (
                <button
                  key={floor.id}
                  onClick={() => setActiveFloorId(floor.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all ${
                    activeFloorId === floor.id 
                    ? 'bg-indigo-50 text-indigo-700 font-medium shadow-sm' 
                    : 'text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <ChevronRight size={14} className={activeFloorId === floor.id ? 'rotate-90 transition-transform' : ''} />
                  {floor.name}
                </button>
              ))}
            </div>
          </div>

          {/* Active Floor Content */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                <Settings size={14} /> Project Settings
              </h3>
            </div>
            <div className="space-y-4 p-3 bg-gray-50 rounded-xl border border-gray-100">
              <div>
                <div className="flex justify-between mb-1">
                  <label className="text-[10px] font-bold text-gray-500 uppercase">Default Wall Thickness</label>
                  <span className="text-[10px] font-mono text-indigo-600">{globalWallThickness}'</span>
                </div>
                <input 
                  type="range"
                  min="0.1"
                  max="2.0"
                  step="0.1"
                  value={globalWallThickness}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setGlobalWallThickness(val);
                    // Optionally apply to all rooms
                    if (confirm('Apply this thickness to all existing rooms?')) {
                      updateActiveFloor({
                        rooms: activeFloor.rooms.map(r => ({ ...r, wallThickness: val }))
                      });
                    }
                  }}
                  className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-bold text-gray-500 uppercase">Snap to Grid</label>
                <button 
                  onClick={() => setSnapToGrid(!snapToGrid)}
                  className={`w-8 h-4 rounded-full transition-colors relative ${snapToGrid ? 'bg-indigo-600' : 'bg-gray-300'}`}
                >
                  <div className={`absolute top-0.5 w-3 h-3 bg-white rounded-full transition-all ${snapToGrid ? 'left-4.5' : 'left-0.5'}`} />
                </button>
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                <Layers size={14} /> Zones ({activeFloor.zones?.length || 0})
              </h3>
              <button 
                onClick={addZone}
                className="p-1 hover:bg-gray-100 rounded text-indigo-600 transition-colors"
                title="Add Zone"
              >
                <Plus size={14} />
              </button>
            </div>
            <div className="space-y-1">
              {activeFloor.zones?.map(zone => (
                <div 
                  key={zone.id}
                  onClick={() => setSelectedIds([zone.id])}
                  className={`group flex items-center justify-between p-2 rounded-lg text-sm cursor-pointer ${
                    selectedId === zone.id ? 'bg-indigo-50 text-indigo-700' : 'hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center gap-2 overflow-hidden">
                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: zone.color }} />
                    <span className="truncate">{zone.name}</span>
                  </div>
                  <span className="text-[10px] text-gray-400">
                    {zone.roomIds.length} rooms
                  </span>
                </div>
              ))}
              {(!activeFloor.zones || activeFloor.zones.length === 0) && (
                <div className="text-[10px] text-gray-400 italic px-2">No zones created</div>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-2">
              <Square size={14} /> Rooms ({activeFloor.rooms.length})
            </h3>
            <div className="space-y-1">
              {activeFloor.rooms.map(room => (
                <div 
                  key={room.id}
                  onClick={() => setSelectedIds([room.id])}
                  className={`group flex items-center justify-between p-2 rounded-lg text-sm cursor-pointer ${
                    selectedId === room.id ? 'bg-indigo-50 text-indigo-700' : 'hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center gap-2 overflow-hidden">
                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: room.color }} />
                    <input 
                      className="bg-transparent border-none focus:ring-0 p-0 w-full truncate"
                      value={room.name}
                      onChange={e => {
                        const newName = e.target.value;
                        updateActiveFloor({
                          rooms: activeFloor.rooms.map(r => r.id === room.id ? { ...r, name: newName } : r)
                        });
                      }}
                    />
                  </div>
                  <span className="text-[10px] text-gray-400 opacity-0 group-hover:opacity-100">
                    {room.width}' x {room.height}'
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Elements List */}
          <div>
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-2">
              <Zap size={14} /> Electrical & Wiring
            </h3>
            <div className="space-y-1">
              {activeFloor.elements.map(el => (
                <div 
                  key={el.id}
                  onClick={() => setSelectedIds([el.id])}
                  className={`flex items-center justify-between p-2 rounded-lg text-sm cursor-pointer ${
                    selectedId === el.id ? 'bg-indigo-50 text-indigo-700' : 'hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: ELEMENT_COLORS[el.type] }} />
                    <span>{el.name}</span>
                  </div>
                  <span className="text-[10px] text-gray-400">({el.x}, {el.y})</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-gray-100 bg-gray-50/50 space-y-2">
          <button 
            onClick={exportProject}
            className="w-full flex items-center justify-center gap-2 py-2 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-all shadow-md active:scale-95 text-sm font-medium"
          >
            <Download size={16} /> Export JSON
          </button>
          <button 
            onClick={exportMarkdown}
            className="w-full flex items-center justify-center gap-2 py-2 px-4 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 rounded-lg transition-all text-sm font-medium"
          >
            <Layers size={16} /> Export Markdown
          </button>
          <div className="pt-2">
            <div className="text-[10px] text-gray-400 font-bold uppercase mb-1">Shortcuts</div>
            <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[9px] text-gray-500">
              <div className="flex justify-between"><span>Del</span><span>Delete</span></div>
              <div className="flex justify-between"><span>Ctrl+Scroll</span><span>Zoom</span></div>
              <div className="flex justify-between"><span>Space+Drag</span><span>Pan</span></div>
              <div className="flex justify-between"><span>Drag</span><span>Move</span></div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col relative overflow-hidden">
        {/* View Mode Toggle */}
        <div className="absolute top-6 right-6 flex gap-1 p-1 bg-white border border-gray-200 rounded-xl shadow-lg z-30">
          <button 
            onClick={() => setIs3D(false)}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${!is3D ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-500 hover:bg-gray-50'}`}
          >
            2D Plan
          </button>
          <button 
            onClick={() => setIs3D(true)}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${is3D ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-500 hover:bg-gray-50'}`}
          >
            3D View
          </button>
        </div>

        {/* Toolbar */}
        <div className="absolute top-6 left-1/2 -translate-x-1/2 flex items-center gap-1 p-1.5 bg-white/90 backdrop-blur-md border border-gray-200 rounded-2xl shadow-xl z-30">
          <ToolButton 
            active={tool === 'select'} 
            onClick={() => setTool('select')} 
            icon={<MousePointer2 size={18} />} 
            label="Select" 
          />
          <ToolButton 
            active={tool === 'pan'} 
            onClick={() => setTool('pan')} 
            icon={<Grid3X3 size={18} />} 
            label="Pan" 
          />
          <div className="w-px h-6 bg-gray-200 mx-1" />
          <ToolButton 
            active={tool === 'room'} 
            onClick={() => setTool('room')} 
            icon={<Square size={18} />} 
            label="Room" 
          />
          <ToolButton 
            active={tool === 'door'} 
            onClick={() => setTool('door')} 
            icon={<DoorOpen size={18} />} 
            label="Door" 
          />
          <ToolButton 
            active={tool === 'window'} 
            onClick={() => setTool('window')} 
            icon={<WindowIcon size={18} />} 
            label="Window" 
          />
          <div className="w-px h-6 bg-gray-200 mx-1" />
          <ToolButton 
            active={tool === 'outlet'} 
            onClick={() => setTool('outlet')} 
            icon={<Zap size={18} />} 
            label="Outlet" 
            color={ELEMENT_COLORS.outlet}
          />
          <CategoryTool 
            label="Switches"
            icon={<ToggleRight size={18} />}
            active={tool.startsWith('switch_')}
            currentTool={tool}
            onSelect={setTool}
            options={[
              { id: 'switch_single', label: 'Single Pole', icon: <ToggleRight size={14} /> },
              { id: 'switch_3way', label: '3-Way Switch', icon: <ToggleRight size={14} /> },
              { id: 'switch_dimmer', label: 'Dimmer Switch', icon: <ToggleRight size={14} /> },
              { id: 'switch_motion', label: 'Motion Switch', icon: <ToggleRight size={14} /> },
            ]}
          />
          <CategoryTool 
            label="Lighting"
            icon={<Lightbulb size={18} />}
            active={tool.startsWith('light_')}
            currentTool={tool}
            onSelect={setTool}
            options={[
              { id: 'light_recessed', label: 'Recessed Light', icon: <Sun size={14} /> },
              { id: 'light_pendant', label: 'Pendant Light', icon: <LampCeiling size={14} /> },
              { id: 'light_sconce', label: 'Wall Sconce', icon: <Lamp size={14} /> },
              { id: 'light_chandelier', label: 'Chandelier', icon: <LampDesk size={14} /> },
            ]}
          />
          <ToolButton 
            active={tool === 'data'} 
            onClick={() => setTool('data')} 
            icon={<Network size={18} />} 
            label="Data Port" 
            color={ELEMENT_COLORS.data}
          />
          <ToolButton 
            active={tool === 'wiring'} 
            onClick={() => setTool('wiring')} 
            icon={<Layers size={18} />} 
            label="Structured Wiring" 
            color={ELEMENT_COLORS.wiring}
          />
          <ToolButton 
            active={tool === 'sensor'} 
            onClick={() => setTool('sensor')} 
            icon={<Cpu size={18} />} 
            label="Sensor" 
            color={ELEMENT_COLORS.sensor}
          />
          <div className="w-px h-6 bg-gray-200 mx-1" />
          <CategoryTool 
            label="Furniture"
            icon={<Sofa size={18} />}
            active={tool.startsWith('furniture_')}
            currentTool={tool}
            onSelect={setTool}
            options={[
              { id: 'furniture_sofa', label: 'Sofa', icon: <Sofa size={14} /> },
              { id: 'furniture_chair', label: 'Chair', icon: <Armchair size={14} /> },
              { id: 'furniture_table', label: 'Table', icon: <Table size={14} /> },
              { id: 'furniture_bed', label: 'Bed', icon: <Bed size={14} /> },
            ]}
          />
          <CategoryTool 
            label="Cabinets"
            icon={<Layout size={18} />}
            active={tool.startsWith('cabinet_')}
            currentTool={tool}
            onSelect={setTool}
            options={[
              { id: 'cabinet_counter', label: 'Countertop', icon: <Layout size={14} /> },
              { id: 'cabinet_lower', label: 'Lower Cabinet', icon: <Layout size={14} /> },
              { id: 'cabinet_upper', label: 'Upper Cabinet', icon: <Layout size={14} /> },
            ]}
          />
          <CategoryTool 
            label="Appliances"
            icon={<Refrigerator size={18} />}
            active={tool.startsWith('appliance_')}
            currentTool={tool}
            onSelect={setTool}
            options={[
              { id: 'appliance_fridge', label: 'Refrigerator', icon: <Refrigerator size={14} /> },
              { id: 'appliance_stove', label: 'Stove/Range', icon: <Microwave size={14} /> },
              { id: 'appliance_washer', label: 'Washer', icon: <WashingMachine size={14} /> },
              { id: 'appliance_dryer', label: 'Dryer', icon: <WashingMachine size={14} /> },
            ]}
          />
          <CategoryTool 
            label="Workstations"
            icon={<Monitor size={18} />}
            active={tool.startsWith('desk_')}
            currentTool={tool}
            onSelect={setTool}
            options={[
              { id: 'desk_workstation', label: 'Desk', icon: <Monitor size={14} /> },
              { id: 'desk_chair', label: 'Desk Chair', icon: <MonitorCheck size={14} /> },
            ]}
          />
          <div className="w-px h-6 bg-gray-200 mx-1" />
          <button 
            onClick={deleteSelected}
            disabled={selectedIds.length === 0}
            className={`p-2 rounded-xl transition-all ${selectedIds.length > 0 ? 'text-red-500 hover:bg-red-50' : 'text-gray-300 cursor-not-allowed'}`}
          >
            <Trash2 size={18} />
          </button>
        </div>

        {/* View Controls */}
        <div className="absolute bottom-6 right-6 flex flex-col gap-2 z-30">
          <div className="flex items-center gap-2 p-1 bg-white border border-gray-200 rounded-xl shadow-lg">
            <button onClick={() => setZoom(z => Math.max(10, z - 5))} className="p-2 hover:bg-gray-100 rounded-lg text-gray-600 font-bold">-</button>
            <div className="flex flex-col items-center px-1">
              <span className="text-[10px] text-gray-400 uppercase font-bold">Zoom</span>
              <span className="text-xs font-mono text-indigo-600 font-bold">{zoom}</span>
            </div>
            <button onClick={() => setZoom(z => Math.min(200, z + 5))} className="p-2 hover:bg-gray-100 rounded-lg text-gray-600 font-bold">+</button>
          </div>
          <button 
            onClick={() => {
              setPan({ x: 100, y: 100 });
              setZoom(40);
            }}
            title="Reset View"
            className="p-3 bg-white border border-gray-200 rounded-xl shadow-lg hover:bg-gray-50 text-indigo-600 flex items-center justify-center transition-all active:scale-90"
          >
            <Home size={18} />
          </button>
          <button 
            onClick={() => setPan({ x: 50, y: 50 })}
            title="Pan to Origin"
            className="p-3 bg-white border border-gray-200 rounded-xl shadow-lg hover:bg-gray-50 text-gray-600 flex items-center justify-center transition-all active:scale-90"
          >
            <Grid3X3 size={18} />
          </button>
          <button 
            onClick={() => setShowGrid(!showGrid)}
            title="Toggle Grid"
            className={`p-3 bg-white border border-gray-200 rounded-xl shadow-lg hover:bg-gray-50 flex items-center justify-center transition-all active:scale-90 ${showGrid ? 'text-indigo-600' : 'text-gray-400'}`}
          >
            <Grid3X3 size={18} className={showGrid ? '' : 'opacity-50'} />
          </button>
          <button 
            onClick={() => setSnapToGrid(!snapToGrid)}
            title="Snap to Grid"
            className={`p-3 bg-white border border-gray-200 rounded-xl shadow-lg hover:bg-gray-50 flex items-center justify-center transition-all active:scale-90 ${snapToGrid ? 'text-indigo-600' : 'text-gray-400'}`}
          >
            <div className="relative">
              <MousePointer2 size={18} />
              {snapToGrid && <div className="absolute -top-1 -right-1 w-2 h-2 bg-indigo-500 rounded-full border border-white" />}
            </div>
          </button>
        </div>

        {/* Canvas */}
        {is3D ? (
          <div className="flex-1 relative overflow-hidden bg-gray-900">
            <ThreeDViewer project={project} activeFloorId={activeFloorId} />
          </div>
        ) : (
          <div 
            ref={canvasRef}
            className={`flex-1 relative bg-[#e9ecef] overflow-hidden ${
              isPanning || isSpacePressed ? 'cursor-grabbing' : 
              isDragging ? 'cursor-grabbing' :
              isResizing ? 'cursor-nwse-resize' :
              tool === 'pan' ? 'cursor-grab' : 
              tool === 'select' ? 'cursor-default' : 
              'cursor-crosshair'
            }`}
            onMouseDown={handleCanvasMouseDown}
            onMouseMove={handleCanvasMouseMove}
            onMouseUp={handleCanvasMouseUp}
            onWheel={(e) => {
              if (e.ctrlKey || e.metaKey) {
                const delta = e.deltaY > 0 ? 0.9 : 1.1;
                setZoom(prev => Math.min(200, Math.max(10, prev * delta)));
              } else {
                setPan(prev => ({ x: prev.x - e.deltaX, y: prev.y - e.deltaY }));
              }
            }}
            onContextMenu={e => e.preventDefault()}
          >
            {/* Infinite Grid Background */}
            {showGrid && (
              <div 
                className="absolute inset-0 pointer-events-none"
                style={{
                  backgroundImage: `
                    linear-gradient(to right, rgba(0,0,0,0.05) 1px, transparent 1px),
                    linear-gradient(to bottom, rgba(0,0,0,0.05) 1px, transparent 1px),
                    linear-gradient(to right, rgba(0,0,0,0.1) 1px, transparent 1px),
                    linear-gradient(to bottom, rgba(0,0,0,0.1) 1px, transparent 1px)
                  `,
                  backgroundSize: `${zoom * 0.5}px ${zoom * 0.5}px, ${zoom * 0.5}px ${zoom * 0.5}px, ${zoom}px ${zoom}px, ${zoom}px ${zoom}px`,
                  backgroundPosition: `${pan.x}px ${pan.y}px`
                }}
              />
            )}

            {/* Render Elements */}
            <div 
              className="absolute"
              style={{ transform: `translate(${pan.x}px, ${pan.y}px)` }}
            >
              {/* Walls Layer (Rendered first for blending) */}
              <div style={{ filter: 'drop-shadow(0 0 1px rgba(0,0,0,0.3))' }}>
                {activeFloor.rooms.map(room => {
                  const wt = room.wallThickness ?? 0.5;
                  const isSelected = selectedIds.includes(room.id);
                  const wallColor = isSelected ? 'bg-indigo-600' : 'bg-gray-700';
                  
                  const segments = room.segments && room.segments.length > 0 
                    ? room.segments 
                    : [{ id: room.id, x: room.x, y: room.y, width: room.width, height: room.height }];

                  return (
                    <React.Fragment key={`walls-${room.id}`}>
                      {segments.map(seg => (
                        <React.Fragment key={`seg-walls-${seg.id}`}>
                          {/* Top Wall */}
                          <div 
                            className={`absolute ${wallColor} pointer-events-none transition-colors duration-200`}
                            style={{
                              left: (seg.x - wt/2) * zoom,
                              top: (seg.y - wt/2) * zoom,
                              width: (seg.width + wt) * zoom,
                              height: wt * zoom,
                              zIndex: isSelected ? 10 : 5
                            }}
                          />
                          {/* Bottom Wall */}
                          <div 
                            className={`absolute ${wallColor} pointer-events-none transition-colors duration-200`}
                            style={{
                              left: (seg.x - wt/2) * zoom,
                              top: (seg.y + seg.height - wt/2) * zoom,
                              width: (seg.width + wt) * zoom,
                              height: wt * zoom,
                              zIndex: isSelected ? 10 : 5
                            }}
                          />
                          {/* Left Wall */}
                          <div 
                            className={`absolute ${wallColor} pointer-events-none transition-colors duration-200`}
                            style={{
                              left: (seg.x - wt/2) * zoom,
                              top: (seg.y - wt/2) * zoom,
                              width: wt * zoom,
                              height: (seg.height + wt) * zoom,
                              zIndex: isSelected ? 10 : 5
                            }}
                          />
                          {/* Right Wall */}
                          <div 
                            className={`absolute ${wallColor} pointer-events-none transition-colors duration-200`}
                            style={{
                              left: (seg.x + seg.width - wt/2) * zoom,
                              top: (seg.y - wt/2) * zoom,
                              width: wt * zoom,
                              height: (seg.height + wt) * zoom,
                              zIndex: isSelected ? 10 : 5
                            }}
                          />
                        </React.Fragment>
                      ))}
                    </React.Fragment>
                  );
                })}
              </div>

              {/* Zones Visualization */}
              {zoneBounds.map(zone => zone.bounds && (
                <motion.div
                  key={zone.id}
                  onClick={() => setSelectedIds([zone.id])}
                  className={`absolute border-2 border-dashed transition-all pointer-events-none ${
                    selectedId === zone.id ? 'border-indigo-600 opacity-100 z-0' : 'border-gray-300 opacity-40 z-0'
                  }`}
                  style={{
                    left: zone.bounds.x * zoom - 4,
                    top: zone.bounds.y * zoom - 4,
                    width: zone.bounds.width * zoom + 8,
                    height: zone.bounds.height * zoom + 8,
                    backgroundColor: `${zone.color}22`, // Very transparent
                    borderRadius: '8px'
                  }}
                >
                  <div className="absolute -top-6 left-0 flex items-center gap-1">
                    <span className="text-[9px] font-black uppercase tracking-widest text-gray-500 bg-white/80 px-1.5 py-0.5 rounded shadow-sm border border-gray-100">
                      {zone.name}
                    </span>
                  </div>
                </motion.div>
              ))}

              {/* Rooms */}
              {activeFloor.rooms.map(room => {
                const isSelected = selectedIds.includes(room.id);
                const segments = room.segments && room.segments.length > 0 
                  ? room.segments 
                  : [{ id: room.id, x: room.x, y: room.y, width: room.width, height: room.height }];

                // Calculate bounding box for the room container
                const minX = Math.min(...segments.map(s => s.x));
                const minY = Math.min(...segments.map(s => s.y));
                const maxX = Math.max(...segments.map(s => s.x + s.width));
                const maxY = Math.max(...segments.map(s => s.y + s.height));

                return (
                  <React.Fragment key={room.id}>
                    {/* Room Background & Shadow (SVG for seamless merging) */}
                    <div 
                      className="absolute pointer-events-none"
                      style={{
                        left: minX * zoom,
                        top: minY * zoom,
                        width: (maxX - minX) * zoom,
                        height: (maxY - minY) * zoom,
                        zIndex: 5,
                        filter: isSelected ? 'drop-shadow(0 10px 15px rgba(0, 0, 0, 0.1)) drop-shadow(0 4px 6px rgba(0, 0, 0, 0.05))' : 'none'
                      }}
                    >
                      <svg 
                        width="100%" 
                        height="100%" 
                        viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
                        preserveAspectRatio="none"
                      >
                        {segments.map(seg => (
                          <rect 
                            key={`bg-${seg.id}`}
                            x={seg.x}
                            y={seg.y}
                            width={seg.width}
                            height={seg.height}
                            fill={room.color}
                            fillOpacity={isDragging && draggedId === room.id ? 0.4 : 0.6}
                          />
                        ))}
                        {/* Outline for selected room - only show on non-neighboring sides */}
                        {isSelected && segments.map(seg => {
                          const hasLeftNeighbor = segments.some(s => s.id !== seg.id && Math.abs(s.x + s.width - seg.x) < 0.1 && s.y < seg.y + seg.height && s.y + s.height > seg.y);
                          const hasRightNeighbor = segments.some(s => s.id !== seg.id && Math.abs(s.x - (seg.x + seg.width)) < 0.1 && s.y < seg.y + seg.height && s.y + s.height > seg.y);
                          const hasTopNeighbor = segments.some(s => s.id !== seg.id && Math.abs(s.y + s.height - seg.y) < 0.1 && s.x < seg.x + seg.width && s.x + s.width > seg.x);
                          const hasBottomNeighbor = segments.some(s => s.id !== seg.id && Math.abs(s.y - (seg.y + seg.height)) < 0.1 && s.x < seg.x + seg.width && s.x + s.width > seg.x);

                          return (
                            <g key={`outline-${seg.id}`}>
                              {!hasLeftNeighbor && <line x1={seg.x} y1={seg.y} x2={seg.x} y2={seg.y + seg.height} stroke="#6366f1" strokeWidth={2 / zoom} />}
                              {!hasRightNeighbor && <line x1={seg.x + seg.width} y1={seg.y} x2={seg.x + seg.width} y2={seg.y + seg.height} stroke="#6366f1" strokeWidth={2 / zoom} />}
                              {!hasTopNeighbor && <line x1={seg.x} y1={seg.y} x2={seg.x + seg.width} y2={seg.y} stroke="#6366f1" strokeWidth={2 / zoom} />}
                              {!hasBottomNeighbor && <line x1={seg.x} y1={seg.y + seg.height} x2={seg.x + seg.width} y2={seg.y + seg.height} stroke="#6366f1" strokeWidth={2 / zoom} />}
                            </g>
                          );
                        })}
                      </svg>
                    </div>

                    {/* Interactive Segments */}
                    {segments.map(seg => (
                      <motion.div
                        key={seg.id}
                        layoutId={seg.id}
                        onMouseDown={(e) => handleItemMouseDown(e, room.id, room.x, room.y)}
                        className={`absolute transition-all ${
                          tool === 'select' ? 'cursor-grab active:cursor-grabbing' : ''
                        }`}
                        style={{
                          left: seg.x * zoom,
                          top: seg.y * zoom,
                          width: seg.width * zoom,
                          height: seg.height * zoom,
                          zIndex: 6,
                          backgroundColor: 'transparent'
                        }}
                      >
                        {/* Only show name on the first segment or if it's the only one */}
                        {(seg.id === segments[0].id || segments.length === 1) && (
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <div className="bg-white/90 px-2 py-0.5 rounded shadow-sm border border-gray-200/50">
                              <span className="text-[9px] font-black text-gray-800 uppercase tracking-widest">
                                {room.name}
                              </span>
                            </div>
                          </div>
                        )}
                        {room.locked && (
                          <div className="absolute top-1 right-1 text-gray-400 opacity-60">
                            <Lock size={10} />
                          </div>
                        )}
                      </motion.div>
                    ))}

                    {/* Resize Handle (Only for rectangular rooms for now) */}
                    {isSelected && !room.locked && (!room.segments || room.segments.length === 0) && (
                      <div 
                        onMouseDown={(e) => handleResizeMouseDown(e, room.id)}
                        className="absolute bottom-0 right-0 w-4 h-4 bg-indigo-500 cursor-nwse-resize flex items-center justify-center rounded-tl-sm"
                        style={{
                          left: (room.x + room.width) * zoom - 16,
                          top: (room.y + room.height) * zoom - 16,
                          zIndex: 20
                        }}
                      >
                        <div className="w-1.5 h-1.5 border-r-2 border-b-2 border-white" />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}

              {/* Elements (Outlets, etc) */}
              {activeFloor.elements.map(el => {
                const isFeature = !!el.metadata?.featureType;
                const orientation = el.metadata?.orientation || 'horizontal';
                const featureWidth = el.metadata?.width || 3;
                const connectedRooms = activeFloor.rooms.filter(r => el.metadata?.connectedRoomIds?.includes(r.id));
                const wallThickness = connectedRooms.length > 0 ? (connectedRooms[0].wallThickness ?? 0.5) : 0.5;
                
                const width = isFeature 
                  ? (orientation === 'horizontal' ? featureWidth * zoom : wallThickness * zoom)
                  : 16;
                const height = isFeature 
                  ? (orientation === 'vertical' ? featureWidth * zoom : wallThickness * zoom)
                  : 16;

                return (
                  <motion.div
                    key={el.id}
                    onMouseDown={(e) => handleItemMouseDown(e, el.id, el.x, el.y)}
                    className={`absolute flex items-center justify-center z-20 transition-all ${
                      selectedId === el.id ? 'ring-2 ring-indigo-500 ring-offset-2 scale-110' : 'hover:scale-105 hover:shadow-md'
                    } ${isFeature ? 'border border-gray-800 shadow-sm' : 'w-4 h-4 -ml-2 -mt-2 rounded-full border border-white shadow-sm'} ${
                      tool === 'select' ? 'cursor-grab active:cursor-grabbing' : ''
                    }`}
                    style={{
                      left: el.x * zoom - (orientation === 'horizontal' ? width / 2 : width / 2),
                      top: el.y * zoom - (orientation === 'vertical' ? height / 2 : height / 2),
                      width,
                      height,
                      backgroundColor: isFeature ? (el.metadata?.color || (el.metadata?.featureType === 'door' ? '#92400e' : '#bae6fd')) : ELEMENT_COLORS[el.type],
                      opacity: isDragging && draggedId === el.id ? 0.6 : 1,
                      borderRadius: isFeature ? '1px' : '9999px'
                    }}
                  >
                    {el.locked && (
                      <div className="absolute -top-3 -right-3 bg-white/80 rounded-full p-0.5 border border-gray-200 shadow-sm z-30">
                        <Lock size={8} className="text-gray-400" />
                      </div>
                    )}
                    {isFeature && el.metadata?.featureType === 'door' && (
                      <div 
                        className="absolute pointer-events-none overflow-visible"
                        style={{ 
                          width: orientation === 'horizontal' ? featureWidth * zoom : wallThickness * zoom,
                          height: orientation === 'vertical' ? featureWidth * zoom : wallThickness * zoom,
                        }}
                      >
                        {/* Door Swing Container */}
                        <div 
                          className="absolute"
                          style={{
                            width: featureWidth * zoom,
                            height: featureWidth * zoom,
                            left: orientation === 'horizontal' 
                              ? (el.metadata?.swingDirection === 'right' ? featureWidth * zoom : 0)
                              : 0,
                            top: orientation === 'vertical'
                              ? (el.metadata?.swingDirection === 'right' ? featureWidth * zoom : 0)
                              : 0,
                            transformOrigin: orientation === 'horizontal'
                              ? (el.metadata?.swingDirection === 'right' ? 'right top' : 'left top')
                              : (el.metadata?.swingDirection === 'right' ? 'left bottom' : 'left top'),
                            transform: (() => {
                              const swing = el.metadata?.swingDirection || 'left';
                              const flip = el.metadata?.flipSwing;
                              let scaleX = 1;
                              let scaleY = 1;
                              let rotate = 0;

                              if (orientation === 'horizontal') {
                                if (swing === 'right') scaleX = -1;
                                if (flip) scaleY = -1;
                              } else {
                                rotate = 90;
                                if (swing === 'right') scaleX = -1;
                                if (flip) scaleY = -1;
                              }
                              return `rotate(${rotate}deg) scale(${scaleX}, ${scaleY})`;
                            })()
                          }}
                        >
                          {/* Arc */}
                          <div 
                            className="absolute w-full h-full border-indigo-400/40 border-dashed border"
                            style={{
                              borderTopLeftRadius: '100%',
                              borderBottom: 'none',
                              borderRight: 'none',
                            }}
                          />
                          {/* Door Leaf */}
                          <div 
                            className="absolute bg-indigo-600/60"
                            style={{
                              width: 2,
                              height: featureWidth * zoom,
                              left: 0,
                              top: 0,
                              transformOrigin: 'top center',
                              transform: 'rotate(-90deg)'
                            }}
                          />
                        </div>
                      </div>
                    )}
                    {!isFeature && (
                      <>
                        {el.type === 'outlet' && <Zap size={8} className="text-white" />}
                        {el.type.startsWith('switch_') && <ToggleRight size={8} className="text-white" />}
                        {el.type === 'light_recessed' && <Sun size={8} className="text-white" />}
                        {el.type === 'light_pendant' && <LampCeiling size={8} className="text-white" />}
                        {el.type === 'light_sconce' && <Lamp size={8} className="text-white" />}
                        {el.type === 'light_chandelier' && <LampDesk size={8} className="text-white" />}
                        {el.type === 'data' && <Network size={8} className="text-white" />}
                        {el.type === 'sensor' && <Cpu size={8} className="text-white" />}
                        {el.type === 'wiring' && <Layers size={8} className="text-white" />}
                      </>
                    )}
                  </motion.div>
                );
              })}

              {/* Drawing Preview */}
              {isDrawing && drawStart && drawEnd && (
                <div 
                  className="absolute border-2 border-dashed border-indigo-500 bg-indigo-500/20 pointer-events-none"
                  style={{
                    left: Math.min(drawStart.x, drawEnd.x) * zoom,
                    top: Math.min(drawStart.y, drawEnd.y) * zoom,
                    width: Math.abs(drawStart.x - drawEnd.x) * zoom,
                    height: Math.abs(drawStart.y - drawEnd.y) * zoom
                  }}
                />
              )}
            </div>
          </div>
        )}
      </main>

      {/* Info Panel (Right) */}
      <AnimatePresence>
        {selectedIds.length > 0 && (
          <motion.aside 
            initial={{ x: 300 }}
            animate={{ x: 0 }}
            exit={{ x: 300 }}
            className="w-72 bg-white border-l border-gray-200 shadow-xl z-20 p-6 overflow-y-auto"
          >
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-bold text-lg">Properties</h2>
              <button onClick={() => setSelectedIds([])} className="text-gray-400 hover:text-gray-600">
                <ChevronRight size={20} />
              </button>
            </div>

            {selectedIds.length > 1 ? (
              <div className="space-y-6">
                <div className="p-4 bg-indigo-50 border border-indigo-100 rounded-xl">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="p-2 bg-indigo-100 rounded-lg text-indigo-600">
                      <Layers size={18} />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-indigo-900">{selectedIds.length} Items Selected</h3>
                      <p className="text-xs text-indigo-700">Multi-selection active</p>
                    </div>
                  </div>
                </div>

                {selectedIds.every(id => id.startsWith('room-')) && (
                  <div className="space-y-4">
                    <div className="space-y-3">
                      <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Bulk Room Actions</p>
                      <button 
                        onClick={mergeRooms}
                        className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-bold shadow-lg shadow-indigo-200 transition-all flex items-center justify-center gap-2"
                      >
                        <Network size={18} />
                        Merge Selected Rooms
                      </button>
                    </div>

                    <PropertyField label="Bulk Color">
                      <div className="flex flex-wrap gap-2">
                        {ROOM_COLORS.map(c => (
                          <button 
                            key={c}
                            onClick={() => updateActiveFloor({
                              rooms: activeFloor.rooms.map(r => selectedIds.includes(r.id) ? { ...r, color: c } : r)
                            })}
                            className="w-6 h-6 rounded-full border-2 border-transparent hover:border-indigo-300"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </PropertyField>

                    <PropertyField label="Bulk Wall Thickness (ft)">
                      <input 
                        type="number" step="0.1" min="0"
                        className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                        placeholder="Set thickness for all..."
                        onChange={e => {
                          const val = parseFloat(e.target.value);
                          if (!isNaN(val)) {
                            updateActiveFloor({
                              rooms: activeFloor.rooms.map(r => selectedIds.includes(r.id) ? { ...r, wallThickness: val } : r)
                            });
                          }
                        }}
                      />
                    </PropertyField>
                  </div>
                )}

                {selectedIds.every(id => id.startsWith('el-')) && (
                  <div className="space-y-4">
                    <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Bulk Element Actions</p>
                    <PropertyField label="Bulk Lock">
                      <div className="flex items-center gap-2">
                        <button 
                          onClick={() => updateActiveFloor({
                            elements: activeFloor.elements.map(el => selectedIds.includes(el.id) ? { ...el, locked: true } : el)
                          })}
                          className="flex-1 py-2 px-3 bg-gray-100 hover:bg-gray-200 rounded-lg text-xs font-medium"
                        >
                          Lock All
                        </button>
                        <button 
                          onClick={() => updateActiveFloor({
                            elements: activeFloor.elements.map(el => selectedIds.includes(el.id) ? { ...el, locked: false } : el)
                          })}
                          className="flex-1 py-2 px-3 bg-gray-100 hover:bg-gray-200 rounded-lg text-xs font-medium"
                        >
                          Unlock All
                        </button>
                      </div>
                    </PropertyField>
                  </div>
                )}

                <div className="pt-6 border-t border-gray-100 flex gap-2">
                  <button 
                    onClick={duplicateSelected}
                    className="flex-1 py-2 px-4 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-lg text-sm font-medium transition-colors"
                  >
                    Duplicate
                  </button>
                  <button 
                    onClick={deleteSelected}
                    className="py-2 px-4 bg-red-50 hover:bg-red-100 border border-red-100 text-red-600 rounded-lg text-sm font-medium transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ) : selectedId && selectedId.startsWith('room-') ? (
              <div className="space-y-4">
                <PropertyField label="Name">
                  <input 
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                    value={activeFloor.rooms.find(r => r.id === selectedId)?.name || ''}
                    onChange={e => {
                      const newName = e.target.value;
                      updateActiveFloor({
                        rooms: activeFloor.rooms.map(r => r.id === selectedId ? { ...r, name: newName } : r)
                      });
                    }}
                  />
                </PropertyField>
                <div className="grid grid-cols-2 gap-4">
                  <PropertyField label="Width (ft)">
                    <input 
                      type="number" step="0.5"
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                      value={activeFloor.rooms.find(r => r.id === selectedId)?.width || 0}
                      onChange={e => {
                        const val = parseFloat(e.target.value);
                        updateActiveFloor({
                          rooms: activeFloor.rooms.map(r => r.id === selectedId ? { ...r, width: val } : r)
                        });
                      }}
                    />
                  </PropertyField>
                  <PropertyField label="Height (ft)">
                    <input 
                      type="number" step="0.5"
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                      value={activeFloor.rooms.find(r => r.id === selectedId)?.height || 0}
                      onChange={e => {
                        const val = parseFloat(e.target.value);
                        updateActiveFloor({
                          rooms: activeFloor.rooms.map(r => r.id === selectedId ? { ...r, height: val } : r)
                        });
                      }}
                    />
                  </PropertyField>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <PropertyField label="X Pos (ft)">
                    <input 
                      type="number" step="0.5"
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                      value={activeFloor.rooms.find(r => r.id === selectedId)?.x || 0}
                      onChange={e => {
                        const val = parseFloat(e.target.value);
                        updateActiveFloor({
                          rooms: activeFloor.rooms.map(r => r.id === selectedId ? { ...r, x: val } : r)
                        });
                      }}
                    />
                  </PropertyField>
                  <PropertyField label="Y Pos (ft)">
                    <input 
                      type="number" step="0.5"
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                      value={activeFloor.rooms.find(r => r.id === selectedId)?.y || 0}
                      onChange={e => {
                        const val = parseFloat(e.target.value);
                        updateActiveFloor({
                          rooms: activeFloor.rooms.map(r => r.id === selectedId ? { ...r, y: val } : r)
                        });
                      }}
                    />
                  </PropertyField>
                </div>
                <PropertyField label="Color">
                  <div className="flex flex-wrap gap-2">
                    {ROOM_COLORS.map(c => (
                      <button 
                        key={c}
                        onClick={() => updateActiveFloor({
                          rooms: activeFloor.rooms.map(r => r.id === selectedId ? { ...r, color: c } : r)
                        })}
                        className={`w-6 h-6 rounded-full border-2 ${activeFloor.rooms.find(r => r.id === selectedId)?.color === c ? 'border-indigo-500' : 'border-transparent'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </PropertyField>

                <PropertyField label="Wall Thickness (ft)">
                  <input 
                    type="number" step="0.1" min="0"
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                    value={activeFloor.rooms.find(r => r.id === selectedId)?.wallThickness ?? 0.5}
                    onChange={e => {
                      const val = parseFloat(e.target.value);
                      updateActiveFloor({
                        rooms: activeFloor.rooms.map(r => r.id === selectedId ? { ...r, wallThickness: val } : r)
                      });
                    }}
                  />
                </PropertyField>

                <PropertyField label="Assign to Zone">
                  <select 
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                    value={activeFloor.zones?.find(z => z.roomIds.includes(selectedId!))?.id || ''}
                    onChange={e => {
                      const zoneId = e.target.value;
                      const newZones = activeFloor.zones?.map(z => {
                        // Remove room from all zones first
                        const filteredIds = z.roomIds.filter(id => id !== selectedId);
                        // Add to selected zone
                        if (z.id === zoneId) {
                          return { ...z, roomIds: [...filteredIds, selectedId!] };
                        }
                        return { ...z, roomIds: filteredIds };
                      });
                      updateActiveFloor({ zones: newZones });
                    }}
                  >
                    <option value="">None</option>
                    {activeFloor.zones?.map(z => (
                      <option key={z.id} value={z.id}>{z.name}</option>
                    ))}
                  </select>
                </PropertyField>

                <PropertyField label="Lock Location">
                  <div className="flex items-center gap-2">
                    <input 
                      type="checkbox"
                      className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                      checked={activeFloor.rooms.find(r => r.id === selectedId)?.locked || false}
                      onChange={e => {
                        const locked = e.target.checked;
                        updateActiveFloor({
                          rooms: activeFloor.rooms.map(r => r.id === selectedId ? { ...r, locked } : r)
                        });
                      }}
                    />
                    <span className="text-sm text-gray-600">Prevent moving or resizing</span>
                  </div>
                </PropertyField>
                
                <div className="pt-4 border-t border-gray-100 flex gap-2">
                  <button 
                    onClick={duplicateSelected}
                    className="flex-1 py-2 px-4 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-lg text-sm font-medium transition-colors"
                  >
                    Duplicate
                  </button>
                  <button 
                    onClick={deleteSelected}
                    className="py-2 px-4 bg-red-50 hover:bg-red-100 border border-red-100 text-red-600 rounded-lg text-sm font-medium transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ) : selectedId && selectedId.startsWith('zone-') ? (
              <div className="space-y-4">
                <PropertyField label="Zone Name">
                  <input 
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                    value={activeFloor.zones?.find(z => z.id === selectedId)?.name || ''}
                    onChange={e => {
                      const newName = e.target.value;
                      updateActiveFloor({
                        zones: activeFloor.zones?.map(z => z.id === selectedId ? { ...z, name: newName } : z)
                      });
                    }}
                  />
                </PropertyField>
                <PropertyField label="Zone Color">
                  <div className="flex flex-wrap gap-2">
                    {ROOM_COLORS.map(c => (
                      <button 
                        key={c}
                        onClick={() => updateActiveFloor({
                          zones: activeFloor.zones?.map(z => z.id === selectedId ? { ...z, color: c } : z)
                        })}
                        className={`w-6 h-6 rounded-full border-2 ${activeFloor.zones?.find(z => z.id === selectedId)?.color === c ? 'border-indigo-500' : 'border-transparent'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </PropertyField>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Rooms in Zone</h4>
                  <div className="max-h-40 overflow-y-auto space-y-1 border border-gray-100 rounded-lg p-2">
                    {activeFloor.rooms.map(room => {
                      const isInZone = activeFloor.zones?.find(z => z.id === selectedId)?.roomIds.includes(room.id);
                      return (
                        <label key={room.id} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-gray-50 p-1 rounded">
                          <input 
                            type="checkbox"
                            checked={isInZone}
                            onChange={e => {
                              const checked = e.target.checked;
                              updateActiveFloor({
                                zones: activeFloor.zones?.map(z => {
                                  if (z.id === selectedId) {
                                    const roomIds = checked 
                                      ? [...z.roomIds, room.id]
                                      : z.roomIds.filter(id => id !== room.id);
                                    return { ...z, roomIds };
                                  }
                                  // If adding to this zone, remove from others
                                  if (checked && z.roomIds.includes(room.id)) {
                                    return { ...z, roomIds: z.roomIds.filter(id => id !== room.id) };
                                  }
                                  return z;
                                })
                              });
                            }}
                            className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span className="truncate">{room.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-4 border-t border-gray-100">
                  <button 
                    onClick={deleteSelected}
                    className="w-full py-2 px-4 bg-red-50 hover:bg-red-100 border border-red-100 text-red-600 rounded-lg text-sm font-medium transition-colors"
                  >
                    Delete Zone
                  </button>
                </div>
              </div>
            ) : selectedId && (selectedId.startsWith('feat-') || (selectedId.startsWith('el-') && activeFloor.elements.find(e => e.id === selectedId)?.metadata?.featureType)) ? (
              <div className="space-y-4">
                <PropertyField label="Type">
                  <select 
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm capitalize"
                    value={activeFloor.elements.find(e => e.id === selectedId)?.metadata?.featureType || 'door'}
                    onChange={e => {
                      const newType = e.target.value;
                      updateActiveFloor({
                        elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, metadata: { ...el.metadata, featureType: newType } } : el)
                      });
                    }}
                  >
                    <option value="door">Door</option>
                    <option value="window">Window</option>
                  </select>
                </PropertyField>
                <PropertyField label="Label">
                  <input 
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                    value={activeFloor.elements.find(e => e.id === selectedId)?.name || ''}
                    onChange={e => {
                      const newName = e.target.value;
                      updateActiveFloor({
                        elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, name: newName } : el)
                      });
                    }}
                  />
                </PropertyField>
                <div className="grid grid-cols-2 gap-4">
                  <PropertyField label="Width (ft)">
                    <input 
                      type="number" step="0.5"
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                      value={activeFloor.elements.find(e => e.id === selectedId)?.metadata?.width || 0}
                      onChange={e => {
                        const val = parseFloat(e.target.value);
                        updateActiveFloor({
                          elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, metadata: { ...el.metadata, width: val } } : el)
                        });
                      }}
                    />
                  </PropertyField>
                  <PropertyField label="Thickness (in)">
                    <input 
                      type="number" step="1"
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                      value={activeFloor.elements.find(e => e.id === selectedId)?.metadata?.thickness || 4}
                      onChange={e => {
                        const val = parseFloat(e.target.value);
                        updateActiveFloor({
                          elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, metadata: { ...el.metadata, thickness: val } } : el)
                        });
                      }}
                    />
                  </PropertyField>
                </div>
                <PropertyField label="Orientation">
                  <select 
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                    value={activeFloor.elements.find(e => e.id === selectedId)?.metadata?.orientation || 'horizontal'}
                    onChange={e => {
                      updateActiveFloor({
                        elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, metadata: { ...el.metadata, orientation: e.target.value } } : el)
                      });
                    }}
                  >
                    <option value="horizontal">Horizontal</option>
                    <option value="vertical">Vertical</option>
                  </select>
                </PropertyField>
                <div className="grid grid-cols-2 gap-4">
                  <PropertyField label="X Pos">
                    <input 
                      type="number" step="0.5"
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                      value={activeFloor.elements.find(e => e.id === selectedId)?.x || 0}
                      onChange={e => {
                        const val = parseFloat(e.target.value);
                        updateActiveFloor({
                          elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, x: val } : el)
                        });
                      }}
                    />
                  </PropertyField>
                  <PropertyField label="Y Pos">
                    <input 
                      type="number" step="0.5"
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                      value={activeFloor.elements.find(e => e.id === selectedId)?.y || 0}
                      onChange={e => {
                        const val = parseFloat(e.target.value);
                        updateActiveFloor({
                          elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, y: val } : el)
                        });
                      }}
                    />
                  </PropertyField>
                </div>
                <PropertyField label="Appearance Color">
                  <input 
                    type="color"
                    className="w-full h-10 p-1 bg-gray-50 border border-gray-200 rounded-lg cursor-pointer"
                    value={activeFloor.elements.find(e => e.id === selectedId)?.metadata?.color || (activeFloor.elements.find(e => e.id === selectedId)?.metadata?.featureType === 'door' ? '#92400e' : '#bae6fd')}
                    onChange={e => {
                      updateActiveFloor({
                        elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, metadata: { ...el.metadata, color: e.target.value } } : el)
                      });
                    }}
                  />
                </PropertyField>

                {activeFloor.elements.find(e => e.id === selectedId)?.metadata?.featureType === 'door' && (
                  <>
                    <PropertyField label="Swing Direction">
                      <div className="flex bg-gray-100 p-1 rounded-lg">
                        <button 
                          className={`flex-1 py-1 text-xs font-medium rounded-md transition-all ${
                            (activeFloor.elements.find(e => e.id === selectedId)?.metadata?.swingDirection || 'left') === 'left' 
                            ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-500 hover:text-gray-700'
                          }`}
                          onClick={() => {
                            updateActiveFloor({
                              elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, metadata: { ...el.metadata, swingDirection: 'left' } } : el)
                            });
                          }}
                        >
                          Left
                        </button>
                        <button 
                          className={`flex-1 py-1 text-xs font-medium rounded-md transition-all ${
                            (activeFloor.elements.find(e => e.id === selectedId)?.metadata?.swingDirection || 'left') === 'right' 
                            ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-500 hover:text-gray-700'
                          }`}
                          onClick={() => {
                            updateActiveFloor({
                              elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, metadata: { ...el.metadata, swingDirection: 'right' } } : el)
                            });
                          }}
                        >
                          Right
                        </button>
                      </div>
                    </PropertyField>
                    <PropertyField label="Swing Side">
                      <button 
                        className="w-full py-2 px-4 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-lg text-sm font-medium transition-colors"
                        onClick={() => {
                          const el = activeFloor.elements.find(e => e.id === selectedId);
                          if (el) {
                            updateActiveFloor({
                              elements: activeFloor.elements.map(e => e.id === selectedId ? { ...e, metadata: { ...e.metadata, flipSwing: !e.metadata?.flipSwing } } : e)
                            });
                          }
                        }}
                      >
                        Flip Swing Side
                      </button>
                    </PropertyField>
                  </>
                )}

                <PropertyField label="Lock Location">
                  <div className="flex items-center gap-2">
                    <input 
                      type="checkbox"
                      className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                      checked={activeFloor.elements.find(e => e.id === selectedId)?.locked || false}
                      onChange={e => {
                        const locked = e.target.checked;
                        updateActiveFloor({
                          elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, locked } : el)
                        });
                      }}
                    />
                    <span className="text-sm text-gray-600">Prevent moving</span>
                  </div>
                </PropertyField>

                <div className="pt-4 border-t border-gray-100 flex gap-2">
                  <button 
                    onClick={duplicateSelected}
                    className="flex-1 py-2 px-4 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-lg text-sm font-medium transition-colors"
                  >
                    Duplicate
                  </button>
                  <button 
                    onClick={deleteSelected}
                    className="py-2 px-4 bg-red-50 hover:bg-red-100 border border-red-100 text-red-600 rounded-lg text-sm font-medium transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ) : selectedId && selectedId.startsWith('el-') ? (
              <div className="space-y-4">
                <PropertyField label="Type">
                  <select 
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm capitalize"
                    value={activeFloor.elements.find(e => e.id === selectedId)?.type || 'other'}
                    onChange={e => {
                      const newType = e.target.value as ElementType;
                      updateActiveFloor({
                        elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, type: newType } : el)
                      });
                    }}
                  >
                    <option value="outlet">Outlet</option>
                    <optgroup label="Switches">
                      <option value="switch_single">Single Pole Switch</option>
                      <option value="switch_3way">3-Way Switch</option>
                      <option value="switch_dimmer">Dimmer Switch</option>
                      <option value="switch_motion">Motion Switch</option>
                    </optgroup>
                    <optgroup label="Lighting">
                      <option value="light_recessed">Recessed Light</option>
                      <option value="light_pendant">Pendant Light</option>
                      <option value="light_sconce">Wall Sconce</option>
                      <option value="light_chandelier">Chandelier</option>
                    </optgroup>
                    <option value="data">Data Port</option>
                    <option value="sensor">Sensor</option>
                    <option value="wiring">Structured Wiring</option>
                    <option value="other">Other</option>
                  </select>
                </PropertyField>
                <PropertyField label="Label">
                  <input 
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                    value={activeFloor.elements.find(e => e.id === selectedId)?.name || ''}
                    onChange={e => {
                      const newName = e.target.value;
                      updateActiveFloor({
                        elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, name: newName } : el)
                      });
                    }}
                  />
                </PropertyField>
                <PropertyField label="Home Assistant Entity ID">
                  <input 
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm font-mono"
                    placeholder="e.g. switch.living_room_light"
                    value={activeFloor.elements.find(e => e.id === selectedId)?.metadata?.entityId || ''}
                    onChange={e => {
                      const entityId = e.target.value;
                      updateActiveFloor({
                        elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, metadata: { ...el.metadata, entityId } } : el)
                      });
                    }}
                  />
                </PropertyField>
                <div className="grid grid-cols-2 gap-4">
                  <PropertyField label="X Pos">
                    <input 
                      type="number" step="0.5"
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                      value={activeFloor.elements.find(e => e.id === selectedId)?.x || 0}
                      onChange={e => {
                        const val = parseFloat(e.target.value);
                        updateActiveFloor({
                          elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, x: val } : el)
                        });
                      }}
                    />
                  </PropertyField>
                  <PropertyField label="Y Pos">
                    <input 
                      type="number" step="0.5"
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                      value={activeFloor.elements.find(e => e.id === selectedId)?.y || 0}
                      onChange={e => {
                        const val = parseFloat(e.target.value);
                        updateActiveFloor({
                          elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, y: val } : el)
                        });
                      }}
                    />
                  </PropertyField>
                </div>

                <PropertyField label="Lock Location">
                  <div className="flex items-center gap-2">
                    <input 
                      type="checkbox"
                      className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                      checked={activeFloor.elements.find(e => e.id === selectedId)?.locked || false}
                      onChange={e => {
                        const locked = e.target.checked;
                        updateActiveFloor({
                          elements: activeFloor.elements.map(el => el.id === selectedId ? { ...el, locked } : el)
                        });
                      }}
                    />
                    <span className="text-sm text-gray-600">Prevent moving</span>
                  </div>
                </PropertyField>

                <div className="pt-4 border-t border-gray-100 flex gap-2">
                  <button 
                    onClick={duplicateSelected}
                    className="flex-1 py-2 px-4 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-lg text-sm font-medium transition-colors"
                  >
                    Duplicate
                  </button>
                  <button 
                    onClick={deleteSelected}
                    className="py-2 px-4 bg-red-50 hover:bg-red-100 border border-red-100 text-red-600 rounded-lg text-sm font-medium transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ) : null}
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}

function CategoryTool({ 
  label, 
  icon, 
  active, 
  options, 
  currentTool, 
  onSelect 
}: { 
  label: string, 
  icon: React.ReactNode, 
  active: boolean, 
  options: { id: string, label: string, icon: React.ReactNode }[],
  currentTool: string,
  onSelect: (id: any) => void
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="relative" onMouseEnter={() => setIsOpen(true)} onMouseLeave={() => setIsOpen(false)}>
      <button 
        className={`p-2.5 rounded-xl transition-all flex items-center justify-center gap-1 ${
          active 
          ? 'bg-indigo-600 text-white shadow-md' 
          : 'text-gray-500 hover:bg-gray-100'
        }`}
      >
        {icon}
        <ChevronDown size={12} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="absolute top-full mt-2 left-1/2 -translate-x-1/2 bg-white border border-gray-200 rounded-xl shadow-2xl p-2 min-w-[160px] z-50"
          >
            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-2 mb-2">{label}</div>
            <div className="grid grid-cols-1 gap-1">
              {options.map(opt => (
                <button
                  key={opt.id}
                  onClick={() => {
                    onSelect(opt.id);
                    setIsOpen(false);
                  }}
                  className={`flex items-center gap-3 w-full p-2 rounded-lg text-xs transition-all ${
                    currentTool === opt.id ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <div className={`p-1.5 rounded-md ${currentTool === opt.id ? 'bg-indigo-100' : 'bg-gray-100'}`}>
                    {opt.icon}
                  </div>
                  {opt.label}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ToolButton({ active, onClick, icon, label, color, disabled }: { 
  active: boolean, 
  onClick: () => void, 
  icon: React.ReactNode, 
  label: string,
  color?: string,
  disabled?: boolean
}) {
  return (
    <button 
      onClick={onClick}
      disabled={disabled}
      title={label}
      className={`relative p-2.5 rounded-xl transition-all flex items-center justify-center ${
        disabled ? 'opacity-30 cursor-not-allowed' :
        active 
        ? 'bg-indigo-600 text-white shadow-md scale-110' 
        : 'text-gray-500 hover:bg-gray-100'
      }`}
    >
      {icon}
      {color && !active && (
        <div className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full" style={{ backgroundColor: color }} />
      )}
    </button>
  );
}

function PropertyField({ label, children }: { label: string, children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">{label}</label>
      {children}
    </div>
  );
}
