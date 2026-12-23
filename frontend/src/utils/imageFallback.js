// Shown when a product photo can't load (bad link, offline, blocked host).
// Inline SVG, so it never makes a network request and can't fail itself.
export const PLACEHOLDER_IMG =
  'data:image/svg+xml;charset=UTF-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">' +
      '<rect width="400" height="300" fill="#d8f3dc"/>' +
      '<text x="200" y="165" font-size="72" text-anchor="middle">🥬</text>' +
    '</svg>'
  );

// Swap in the placeholder once, so a failing fallback can't loop
export const onImgError = (e) => {
  const img = e.currentTarget;
  if (img.src === PLACEHOLDER_IMG) return;
  img.src = PLACEHOLDER_IMG;
};
