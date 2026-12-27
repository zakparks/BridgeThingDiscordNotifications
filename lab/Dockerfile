FROM rust:1.94-trixie
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-dejavu-core libusb-1.0-0-dev libdbus-1-dev libasound2-dev pkg-config clang libclang-dev cmake libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf ffmpeg dbus zip unzip curl git nodejs procps
ENV CC=clang CXX=clang++
RUN curl -sSfL -o /tmp/d.zip https://github.com/denoland/deno/releases/download/v2.9.6/deno-x86_64-unknown-linux-gnu.zip && echo "394f07f4da2bebe6ce6f1e7ce0fa16429b29b08c35e3fac3fe25972676dff4b2  /tmp/d.zip" | sha256sum -c && unzip -q /tmp/d.zip -d /usr/local/bin
RUN git clone -q https://github.com/JoeyEamigh/bridgething.git /src && cd /src && git checkout -q db5006f313135f97902ed53f7987878df7979c4f
WORKDIR /src
RUN cargo build -j 10 -p bridgething --features test-tap
RUN cargo test -j 8 -p bridgething-desktop --no-run --test headless --test extensions
