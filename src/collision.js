// Vektör kütüphanesinden bağımsız matematik: testlerde ve oyunda aynı kod çalışır.
export function distanceSquared(a, b) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
}

export function spheresOverlap(a, ra, b, rb) {
  return distanceSquared(a, b) < (ra + rb) ** 2;
}

// p(t) = a + t(b-a). İlk kesişim t'sini [0,1] aralığında döndürür.
// Yalnız son noktayı test etmek hızlı lazerin asteroidi atlamasına yol açar.
export function segmentSphere(a, b, center, radius) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const mx = a.x - center.x, my = a.y - center.y, mz = a.z - center.z;
  const c = mx * mx + my * my + mz * mz - radius * radius;
  if (c <= 0) return 0;
  const aa = dx * dx + dy * dy + dz * dz;
  if (aa === 0) return null;
  const bb = mx * dx + my * dy + mz * dz;
  const discriminant = bb * bb - aa * c;
  if (discriminant < 0) return null;
  const t = (-bb - Math.sqrt(discriminant)) / aa;
  return t >= 0 && t <= 1 ? t : null;
}

// İki hareketli küreyi birinin referans çerçevesinde test et.
export function movingSpheres(a0, a1, ra, b0, b1, rb) {
  const relativeStart = { x: a0.x - b0.x, y: a0.y - b0.y, z: a0.z - b0.z };
  const relativeEnd = { x: a1.x - b1.x, y: a1.y - b1.y, z: a1.z - b1.z };
  return segmentSphere(relativeStart, relativeEnd, { x: 0, y: 0, z: 0 }, ra + rb);
}
