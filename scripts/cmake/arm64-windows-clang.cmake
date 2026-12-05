# Cross-compile llama.cpp for Windows on ARM (aarch64-pc-windows-msvc) with clang.
# Use from an MSVC developer environment set up for amd64_arm64 (vcvarsall).
# llama.cpp requires clang here: MSVC can't build its ARM CPU kernels for a
# chosen architecture. The CPU level is set separately via GGML_CPU_ARM_ARCH.
set(CMAKE_SYSTEM_NAME Windows)
set(CMAKE_SYSTEM_PROCESSOR arm64)

set(target arm64-pc-windows-msvc)
set(CMAKE_C_COMPILER clang)
set(CMAKE_CXX_COMPILER clang++)
set(CMAKE_C_COMPILER_TARGET ${target})
set(CMAKE_CXX_COMPILER_TARGET ${target})
set(CMAKE_ASM_COMPILER_TARGET ${target})

set(warn_c_flags "-Wno-format -Wno-unused-variable -Wno-unused-function -Wno-gnu-zero-variadic-macro-arguments")
set(CMAKE_C_FLAGS_INIT "-fvectorize -ffp-model=fast -fno-finite-math-only ${warn_c_flags}")
set(CMAKE_CXX_FLAGS_INIT "-fvectorize -ffp-model=fast -fno-finite-math-only ${warn_c_flags}")
