import React, { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Environment, ContactShadows, Text } from '@react-three/drei';
import { Project, Floor, Room, Element, ElementType } from '../types';
import { ELEMENT_COLORS } from '../constants';

interface ThreeDViewerProps {
  project: Project;
  activeFloorId: string;
}

const WALL_HEIGHT = 8;

function Room3D({ room, elements }: { room: Room, elements: Element[] }) {
  const wt = room.wallThickness ?? 0.5;
  const segments = room.segments && room.segments.length > 0 
    ? room.segments 
    : [{ id: room.id, x: room.x, y: room.y, width: room.width, height: room.height }];
  
  // Find features (doors/windows) associated with this room
  const roomFeatures = elements.filter(el => 
    el.metadata?.featureType && 
    el.metadata.connectedRoomIds?.includes(room.id)
  );

  return (
    <group>
      {segments.map(seg => {
        // Check neighbors to hide internal walls
        // A neighbor exists if there's another segment that shares an edge
        const hasLeftNeighbor = segments.some(s => s.id !== seg.id && Math.abs(s.x + s.width - seg.x) < 0.1 && s.y < seg.y + seg.height && s.y + s.height > seg.y);
        const hasRightNeighbor = segments.some(s => s.id !== seg.id && Math.abs(s.x - (seg.x + seg.width)) < 0.1 && s.y < seg.y + seg.height && s.y + s.height > seg.y);
        const hasTopNeighbor = segments.some(s => s.id !== seg.id && Math.abs(s.y + s.height - seg.y) < 0.1 && s.x < seg.x + seg.width && s.x + s.width > seg.x);
        const hasBottomNeighbor = segments.some(s => s.id !== seg.id && Math.abs(s.y - (seg.y + seg.height)) < 0.1 && s.x < seg.x + seg.width && s.x + s.width > seg.x);

        return (
          <group key={seg.id} position={[seg.x + seg.width / 2, 0, seg.y + seg.height / 2]}>
            {/* Floor */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
              <planeGeometry args={[seg.width, seg.height]} />
              <meshStandardMaterial color={room.color} transparent opacity={0.6} />
            </mesh>

            {/* Walls */}
            {!hasLeftNeighbor && (
              <mesh position={[-seg.width / 2, WALL_HEIGHT / 2, 0]}>
                <boxGeometry args={[wt, WALL_HEIGHT, seg.height + wt]} />
                <meshStandardMaterial color="#ffffff" polygonOffset polygonOffsetFactor={1} />
              </mesh>
            )}
            {!hasRightNeighbor && (
              <mesh position={[seg.width / 2, WALL_HEIGHT / 2, 0]}>
                <boxGeometry args={[wt, WALL_HEIGHT, seg.height + wt]} />
                <meshStandardMaterial color="#ffffff" polygonOffset polygonOffsetFactor={1} />
              </mesh>
            )}
            {!hasTopNeighbor && (
              <mesh position={[0, WALL_HEIGHT / 2, -seg.height / 2]}>
                <boxGeometry args={[seg.width + wt, WALL_HEIGHT, wt]} />
                <meshStandardMaterial color="#ffffff" polygonOffset polygonOffsetFactor={1} />
              </mesh>
            )}
            {!hasBottomNeighbor && (
              <mesh position={[0, WALL_HEIGHT / 2, seg.height / 2]}>
                <boxGeometry args={[seg.width + wt, WALL_HEIGHT, wt]} />
                <meshStandardMaterial color="#ffffff" polygonOffset polygonOffsetFactor={1} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Features (Doors/Windows) - Positioned absolutely within the room group */}
      {roomFeatures.map(f => {
        const isHorizontal = f.metadata?.orientation === 'horizontal';
        const fWidth = f.metadata?.width || 3;
        const fHeight = f.metadata?.featureType === 'door' ? 6.8 : 4;
        const fThickness = wt + 0.1;
        const fY = f.metadata?.featureType === 'door' ? fHeight / 2 : 2 + fHeight / 2;
        
        return (
          <mesh 
            key={f.id} 
            position={[f.x, fY, f.y]}
          >
            <boxGeometry args={isHorizontal ? [fWidth, fHeight, fThickness] : [fThickness, fHeight, fWidth]} />
            <meshStandardMaterial color={f.metadata?.featureType === 'door' ? '#92400e' : '#bae6fd'} />
          </mesh>
        );
      })}

      {/* Label - Positioned at the center of the first segment */}
      <Text
        position={[segments[0].x + segments[0].width / 2, WALL_HEIGHT + 1, segments[0].y + segments[0].height / 2]}
        fontSize={1}
        color="#333"
        anchorX="center"
        anchorY="middle"
        rotation={[-Math.PI / 4, 0, 0]}
      >
        {room.name}
      </Text>
    </group>
  );
}

function Element3D({ element }: { element: Element }) {
  if (element.metadata?.featureType) return null; // Handled by Wall3D
  const color = ELEMENT_COLORS[element.type] || '#ffffff';
  const isLight = element.type.startsWith('light_');
  
  // Determine dimensions based on type
  let dims: [number, number, number] = [0.6, 0.6, 0.6]; // Default sphere-like size
  let isBox = false;
  let yPos = 0.5;

  if (element.type.startsWith('furniture_')) {
    isBox = true;
    if (element.type === 'furniture_sofa') dims = [6, 2.5, 3];
    else if (element.type === 'furniture_chair') dims = [2, 2.5, 2];
    else if (element.type === 'furniture_table') dims = [4, 2.5, 4];
    else if (element.type === 'furniture_bed') dims = [5, 2, 7];
    yPos = dims[1] / 2;
  } else if (element.type.startsWith('cabinet_')) {
    isBox = true;
    dims = [2, 3, 2];
    if (element.type === 'cabinet_upper') yPos = 5;
    else yPos = dims[1] / 2;
  } else if (element.type.startsWith('appliance_')) {
    isBox = true;
    if (element.type === 'appliance_fridge') dims = [3, 6, 3];
    else dims = [3, 3, 3];
    yPos = dims[1] / 2;
  } else if (element.type.startsWith('desk_')) {
    isBox = true;
    if (element.type === 'desk_workstation') dims = [5, 2.5, 2.5];
    else dims = [2, 2.5, 2];
    yPos = dims[1] / 2;
  }

  if (isLight) yPos = WALL_HEIGHT - 0.5;
  
  return (
    <group position={[element.x, yPos, element.y]}>
      <mesh>
        {isBox ? (
          <boxGeometry args={dims} />
        ) : (
          <sphereGeometry args={[0.3, 16, 16]} />
        )}
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={isLight ? 1 : 0.1} />
      </mesh>
      {isLight && <pointLight color={color} intensity={1} distance={15} castShadow />}
    </group>
  );
}

export default function ThreeDViewer({ project, activeFloorId }: ThreeDViewerProps) {
  const activeFloor = project.floors.find(f => f.id === activeFloorId) || project.floors[0];

  return (
    <div className="w-full h-full bg-gray-900 relative">
      <div className="absolute top-4 left-4 z-10 bg-black/50 backdrop-blur-md p-3 rounded-lg border border-white/10 text-white pointer-events-none">
        <h2 className="text-sm font-bold uppercase tracking-widest mb-1">{activeFloor.name}</h2>
        <p className="text-[10px] opacity-70">Orbit: Left Click | Pan: Right Click | Zoom: Scroll</p>
      </div>
      
      <Canvas shadows dpr={[1, 2]}>
        <PerspectiveCamera makeDefault position={[30, 30, 30]} fov={50} />
        <OrbitControls makeDefault minPolarAngle={0} maxPolarAngle={Math.PI / 2.1} />
        
        <ambientLight intensity={0.5} />
        <spotLight position={[10, 20, 10]} angle={0.15} penumbra={1} intensity={1} castShadow />
        <directionalLight position={[-10, 20, -10]} intensity={0.5} />
        
        <Suspense fallback={null}>
          <group position={[-15, 0, -15]}> {/* Center the floor plan roughly */}
            {activeFloor.rooms.map(room => (
              <Room3D key={room.id} room={room} elements={activeFloor.elements} />
            ))}
            {activeFloor.elements.map(el => (
              <Element3D key={el.id} element={el} />
            ))}
            
            {/* Ground Plane */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[15, -0.01, 15]} receiveShadow>
              <planeGeometry args={[100, 100]} />
              <meshStandardMaterial color="#1a1a1a" />
            </mesh>
            <gridHelper args={[100, 100, 0x444444, 0x222222]} position={[15, 0, 15]} />
          </group>
          
          <Environment preset="city" />
          <ContactShadows position={[0, -0.01, 0]} opacity={0.4} scale={40} blur={2} far={4.5} />
        </Suspense>
      </Canvas>
    </div>
  );
}
