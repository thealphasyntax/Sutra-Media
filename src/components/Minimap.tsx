import React from 'react';
import { CanvasNode, ThemeMode } from '../types/canvas';

interface MinimapProps {
  nodes: CanvasNode[];
  camera: { x: number; y: number; zoom: number };
  viewport: { width: number; height: number };
  theme: ThemeMode;
  onJumpTo: (worldX: number, worldY: number) => void;
}

export const Minimap: React.FC<MinimapProps> = ({
  nodes,
  camera,
  viewport,
  theme,
  onJumpTo,
}) => {
  const isPaper = theme === 'paper';
  const mapW = 164;
  const mapH = 104;
  const scale = 0.06;

  const toMapX = (wx: number) => mapW / 2 + wx * scale;
  const toMapY = (wy: number) => mapH / 2 + wy * scale;

  const viewWorldX = -camera.x / camera.zoom;
  const viewWorldY = -camera.y / camera.zoom;
  const viewWorldW = viewport.width / camera.zoom;
  const viewWorldH = viewport.height / camera.zoom;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const clickY = e.clientY - rect.top;
        const wx = (clickX - mapW / 2) / scale;
        const wy = (clickY - mapH / 2) / scale;
        onJumpTo(wx, wy);
      }}
      title="Click anywhere to jump camera"
      className={`hidden sm:block fixed bottom-4 right-4 z-30 rounded-lg border cursor-pointer overflow-hidden backdrop-blur-md transition-colors ${
        isPaper
          ? 'bg-[#FFFFFF]/85 border-[#DCD8CE] shadow-sm'
          : 'bg-[#161614]/85 border-[#2A2A26] shadow-lg'
      }`}
      style={{ width: mapW, height: mapH }}
    >
      <div
        className={`absolute top-1 left-2 font-mono-tech text-[8.5px] uppercase tracking-wider ${
          isPaper ? 'text-[#8C8980]' : 'text-[#6D6A62]'
        }`}
      >
        RADAR
      </div>

      {/* Render miniature nodes */}
      {nodes.map((node) => (
        <div
          key={node.id}
          style={{
            left: toMapX(node.x),
            top: toMapY(node.y),
            width: Math.max(4, node.width * scale),
            height: Math.max(3, (node.height || 130) * scale),
          }}
          className={`absolute rounded-[1px] ${
            node.kind === 'zone'
              ? isPaper
                ? 'border border-[#C9C5BA] bg-transparent'
                : 'border border-[#383832] bg-transparent'
              : node.kind === 'gauge'
                ? 'bg-[#E64815]'
                : isPaper
                  ? 'bg-[#2C2C28]/70'
                  : 'bg-[#D6D3CA]/70'
          }`}
        />
      ))}

      {/* Active Viewport Rect */}
      <div
        style={{
          left: toMapX(viewWorldX),
          top: toMapY(viewWorldY),
          width: Math.max(10, viewWorldW * scale),
          height: Math.max(8, viewWorldH * scale),
        }}
        className="absolute border border-[#E64815] bg-[#E64815]/10 pointer-events-none"
      />
    </div>
  );
};
