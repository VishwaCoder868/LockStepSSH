# Test SSH server for Lockstep SSH. NOT for production: the passwords are public.
ARG UBUNTU_VERSION=26.04
FROM ubuntu:${UBUNTU_VERSION}

# Extra packages, for example sudo-rs (the new sudo written in Rust).
ARG EXTRA_PACKAGES=""
RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      openssh-server sudo procps $EXTRA_PACKAGES \
 && rm -rf /var/lib/apt/lists/*

# "locked" = root has no password (Ubuntu default). "password" = su root works.
ARG ROOT_MODE=locked
COPY users.txt setup-users.sh /tmp/setup/
RUN sh /tmp/setup/setup-users.sh "$ROOT_MODE" && rm -r /tmp/setup

RUN mkdir -p /run/sshd
EXPOSE 22
# -D: stay in the foreground, -e: write logs to "docker compose logs"
CMD ["/usr/sbin/sshd", "-D", "-e"]
