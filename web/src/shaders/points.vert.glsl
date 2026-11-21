attribute float aCluster;
attribute float aValue;          // 0..1 gene expression
uniform float uWorldSize;
uniform float uPxPerUnit;
uniform float uHighlight;
uniform float uShowExpression;   // 0 = cluster colours, 1 = expression
uniform vec3 uPalette[12];

varying vec3 vColor;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;

  float size = uWorldSize;
  int code = min(int(aCluster + 0.5), 11);
  vec3 clusterColour = uPalette[code];

  if (uShowExpression > 0.5) {
    // Sequential: dark (low) to bright yellow (high) — simple and ordered
    vColor = mix(vec3(0.1), vec3(1.0, 0.9, 0.2), aValue);
  } else {
    vColor = clusterColour;
  }

  if (uHighlight >= 0.0 && abs(aCluster - uHighlight) < 0.5) {
    size *= 1.6;
    vColor = mix(vColor, vec3(1.0), 0.3);
  }

  gl_PointSize = size * uPxPerUnit / -mv.z;
}