#version 440

// A shadow from a blurred shape: `tint` wherever the shape is, as strong as
// `strength`, and deepened by `again` as a second shadow laid on the first.

layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;

layout(std140, binding = 0) uniform buf {
  mat4 qt_Matrix;
  float qt_Opacity;
  vec4 tint;
  float strength;
  float again;
};
layout(binding = 1) uniform sampler2D source;

void main() {
  float shape = texture(source, qt_TexCoord0).a;
  float alpha = 1.0 - (1.0 - clamp(strength, 0.0, 1.0) * shape) * (1.0 - clamp(again, 0.0, 1.0) * shape);
  fragColor = vec4(tint.rgb * alpha, alpha) * qt_Opacity;
}
