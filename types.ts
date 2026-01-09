
export interface Particle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  text: string;
  type: 'rocket' | 'word' | 'spark';
  alpha: number;
  rotation: number;
  rotationSpeed: number;
  isSettled: boolean;
  width?: number;
  height?: number;
  color?: string;
  fontSize?: number;
  gravityMult?: number;
  frictionMult?: number;
  bounceCount?: number;
}

export interface AnimationState {
  particles: Particle[];
}
