#version 440

// One pass of a Gaussian blur, across or down: `way` is the step to the next
// point of the source, and `sigma` the blur's width in those steps. Twenty-
// four points either side reach three widths at a sigma of eight; a wider
// blur is worked on a smaller copy (ArtCard.qml).

layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;

layout(std140, binding = 0) uniform buf {
  mat4 qt_Matrix;
  float qt_Opacity;
  vec2 way;
  float sigma;
};
layout(binding = 1) uniform sampler2D source;

void main() {
  if (sigma < 0.05) {
    fragColor = texture(source, qt_TexCoord0) * qt_Opacity;
    return;
  }
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -24; i <= 24; i++) {
    float weight = exp(-float(i * i) / (2.0 * sigma * sigma));
    sum += texture(source, qt_TexCoord0 + way * float(i)) * weight;
    total += weight;
  }
  fragColor = sum / total * qt_Opacity;
}
