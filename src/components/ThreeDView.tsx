import React, { Suspense, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { 
  OrbitControls, 
  PerspectiveCamera, 
  Environment, 
  ContactShadows, 
  Grid, 
  Text,
  Float,
  Edges
} from '@react-three/drei';
import { DesignJSON } from '../types';
import { cn } from '../lib/utils';

interface FurniturePartProps {
  width: number;
  height: number;
  depth: number;
  position: [number, number, number];
  color?: string;
  showWireframe: boolean;
  label: string;
}

function FurniturePart({ width, height, depth, position, color = "#ea580c", showWireframe, label }: FurniturePartProps) {
  const scale = 0.01; 
  const w = width * scale;
  const h = height * scale;
  const d = depth * scale;

  return (
    <group position={position.map(p => p * scale) as [number, number, number]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial 
          color={color} 
          roughness={0.2} 
          metalness={0.1} 
          transparent={showWireframe}
          opacity={showWireframe ? 0.3 : 1}
        />
        <Edges color="white" threshold={15} />
      </mesh>
      
      {/* Dimension Labels */}
      <Text
        position={[0, h / 2 + 0.05, 0]}
        fontSize={0.05}
        color="white"
        anchorX="center"
        anchorY="middle"
      >
        {label}
      </Text>
    </group>
  );
}

export default function ThreeDView({ design }: { design: DesignJSON | null }) {
  const [showWireframe, setShowWireframe] = useState(false);

  if (!design) return null;

  return (
    <div className="w-full h-full min-h-[400px] bg-[#0F172A] rounded-xl overflow-hidden relative border border-slate-800 shadow-2xl">
      <Canvas shadows dpr={[1, 2]} camera={{ position: [2, 2, 2], fov: 45 }}>
        <color attach="background" args={['#0F172A']} />
        <PerspectiveCamera makeDefault position={[2, 2, 2]} />
        <OrbitControls makeDefault minPolarAngle={0} maxPolarAngle={Math.PI / 1.75} />
        
        <ambientLight intensity={0.4} />
        <spotLight position={[5, 5, 5]} angle={0.25} penumbra={1} intensity={1.5} castShadow shadow-mapSize={[1024, 1024]} />
        <directionalLight position={[-5, 5, -5]} intensity={0.5} color="#94a3b8" />
        
        <Suspense fallback={null}>
          <group position={[0, 0, 0]}>
            {design.elements.map((el, i) => {
              // Layout logic: arrange elements along X axis with spacing
              const spacing = 0.5; // meters
              const xOffset = (i - (design.elements.length - 1) / 2) * spacing;
              return (
                <FurniturePart 
                  key={el.id}
                  width={el.width}
                  height={el.height}
                  depth={el.depth}
                  position={[xOffset * 100, el.height / 2, 0]}
                  showWireframe={showWireframe}
                  label={`${el.type} (${el.width}x${el.height})`}
                />
              );
            })}
          </group>
          
          <Environment preset="night" />
          <ContactShadows 
            position={[0, 0, 0]} 
            opacity={0.6} 
            scale={20} 
            blur={2.5} 
            far={4} 
            color="#000000"
          />
        </Suspense>
        
        <Grid 
          infiniteGrid 
          fadeDistance={30} 
          fadeStrength={5} 
          cellSize={0.1} 
          sectionSize={1} 
          sectionColor="#334155" 
          cellColor="#1e293b" 
          position={[0, -0.001, 0]}
        />
      </Canvas>
      
      {/* Controls Overlay */}
      <div className="absolute top-4 right-4 flex flex-col gap-2">
        <button 
          onClick={() => setShowWireframe(!showWireframe)}
          className={cn(
            "px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all border",
            showWireframe 
              ? "bg-orange-600 border-orange-500 text-white" 
              : "bg-slate-800/80 border-slate-700 text-slate-400 hover:text-white"
          )}
        >
          {showWireframe ? 'Solid View' : 'Wireframe'}
        </button>
      </div>

      <div className="absolute bottom-4 left-4 flex items-center gap-2 pointer-events-none">
        <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
        <span className="text-[10px] text-slate-400 font-mono uppercase tracking-widest">
          Engineered Viewport v2.0
        </span>
      </div>
    </div>
  );
}
