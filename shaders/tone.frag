#version 440

// The picture's tone: brightness, contrast, saturation and a filter, as one
// matrix over its sRGB values (ArtCard.js, toneMatrix). `red`, `green` and
// `blue` are its rows; the fourth of each is added, in 0 to 1.

layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;

layout(std140, binding = 0) uniform buf {
  mat4 qt_Matrix;
  float qt_Opacity;
  vec4 red;
  vec4 green;
  vec4 blue;
};
layout(binding = 1) uniform sampler2D source;

void main() {
  vec4 pixel = texture(source, qt_TexCoord0);
  vec3 colour = pixel.a > 0.0 ? pixel.rgb / pixel.a : vec3(0.0);
  vec3 toned = clamp(vec3(dot(red.rgb, colour) + red.a, dot(green.rgb, colour) + green.a, dot(blue.rgb, colour) + blue.a), 0.0, 1.0);
  fragColor = vec4(toned * pixel.a, pixel.a) * qt_Opacity;
}
