attribute float aCluster;
attribute float aValue;
attribute vec3 aPosB;
attribute float aSelected;

uniform float uWorldSize;
uniform float uViewportHeight;
uniform float uHighlight;
uniform vec3 uPalette[12];
uniform float uMix;
uniform float uDimOthers;
uniform float uShowPres;

varying vec3 vColor;

void main() {
  vec3 p = mix(position, aPosB, uMix);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uWorldSize * length(modelViewMatrix[0].xyz) * projectionMatrix[1][1] * 0.5 * uViewportHeight / -mv.z;

  int code = min(int(aCluster + 0.5), 11);
  vColor = uPalette[code];

  if (uShowPres > 0.5) {
    vColor = mix(vec3(0.2, 0.2, 0.2), vec3(1.0, 0.9, 0.2), clamp(aValue, 0.0, 1.0));
  }

  if (uHighlight >= 0.0 && abs(aCluster - uHighlight) < 0.25) {
    gl_PointSize *= 1.6;
    vColor = mix(vColor, vec3(1.0), 0.3);
  }

  if (aSelected > 1.5) {
    gl_PointSize *= 2.0;
    vColor = vec3(1.0);
  } else if (aSelected > 0.5) {
    gl_PointSize *= 1.5;
    vColor = mix(vColor, vec3(1.0), 0.5);
  } else if (uDimOthers > 0.5) {
    vColor *= 0.35;
  }
}