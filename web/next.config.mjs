/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  devIndicators: false,
  serverExternalPackages: ["kokoro-js", "@huggingface/transformers", "onnxruntime-node"],
  outputFileTracingIncludes: {
    "/api/speech": [
      "./node_modules/kokoro-js/voices/af_{bella,heart}.bin",
      // Name each library: a wildcard would also ship the CUDA providers.
      "./node_modules/onnxruntime-node/bin/napi-v3/linux/x64/{onnxruntime_binding.node,libonnxruntime.so.1,libonnxruntime_providers_shared.so}",
      "./node_modules/@huggingface/transformers/.cache/onnx-community/Kokoro-82M-v1.0-ONNX/**/*",
    ],
  },
  outputFileTracingExcludes: {
    "/api/speech": [
      "./node_modules/onnxruntime-node/bin/napi-v3/darwin/**/*",
      "./node_modules/onnxruntime-node/bin/napi-v3/win32/**/*",
      "./node_modules/onnxruntime-node/bin/napi-v3/linux/arm64/**/*",
      "./node_modules/onnxruntime-node/bin/napi-v3/linux/x64/libonnxruntime_providers_{cuda,tensorrt}.so",
      "./node_modules/onnxruntime-node/bin/napi-v3/linux/x64/libonnxruntime.so.1.21.0",
      "./node_modules/onnxruntime-web/dist/*",
    ],
  },
};
