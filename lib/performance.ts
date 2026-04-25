export const getDevicePerformance = (): 'low' | 'medium' | 'high' => {
  // Check memory if available
  if ('deviceMemory' in navigator && (navigator as any).deviceMemory < 4) {
    return 'low';
  }
  // Check CPU cores
  if ('hardwareConcurrency' in navigator && (navigator as any).hardwareConcurrency < 4) {
    return 'medium';
  }
  return 'high';
};
