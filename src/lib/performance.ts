export type DevicePerformance = 'low' | 'medium' | 'high';

export const getDevicePerformance = (): DevicePerformance => {
  // Check navigator.deviceMemory if available (Chrome/Edge/Opera)
  const memory = (navigator as any).deviceMemory;
  
  if (memory) {
    if (memory >= 8) return 'high';
    if (memory >= 4) return 'medium';
    return 'low';
  }

  // Fallback to hardwareConcurrency (CPU cores)
  const cores = navigator.hardwareConcurrency || 4;
  if (cores >= 8) return 'high';
  if (cores >= 4) return 'medium';
  return 'low';
};
