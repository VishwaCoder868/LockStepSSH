#!/bin/sh
# Runs once, while the Docker image is being built.
set -eu
root_mode="$1"
users=/tmp/setup/users.txt

for name in normal sudoer nopass developer; do
  useradd -m -s /bin/bash "$name"
  echo "This file belongs to $name" > "/home/$name/hello.txt"
  chown "$name:$name" "/home/$name/hello.txt"
  chmod 700 "/home/$name"
done

# Set passwords. The root line is used only when root_mode is "password".
grep -v '^root:' "$users" | chpasswd
if [ "$root_mode" = password ]; then
  grep '^root:' "$users" | chpasswd
fi

# sudoer: sudo asks for a password. nopass: sudo does not ask.
usermod -aG sudo sudoer
echo 'nopass ALL=(ALL:ALL) NOPASSWD: ALL' > /etc/sudoers.d/nopass
chmod 440 /etc/sudoers.d/nopass

# Root-owned file for the read/edit/write tests.
echo "Only root can read this" > /root/secret.txt
chmod 600 /root/secret.txt
chmod 700 /root
