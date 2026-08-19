export function easeOutCubic(t){ return 1 - Math.pow(1 - t, 3); }
export function lerp(a,b,t){ return a + (b-a)*t; }
